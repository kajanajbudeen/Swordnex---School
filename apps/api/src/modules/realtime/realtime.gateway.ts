import { WebSocketGateway, WebSocketServer, OnGatewayConnection, OnGatewayDisconnect } from '@nestjs/websockets';
import { Server, WebSocket } from 'ws';
import { JwtService } from '@nestjs/jwt';
import { IncomingMessage } from 'http';
import { RedisQueueService } from './redis-queue.service';

interface AuthenticatedClient {
  socket: WebSocket;
  userId: string;
  tenantId: string | null;
  role: string;
}

@WebSocketGateway({ path: '/ws' })
export class RealtimeGateway implements OnGatewayConnection, OnGatewayDisconnect {
  @WebSocketServer()
  server: Server;

  private clients = new Map<WebSocket, AuthenticatedClient>();

  constructor(
    private readonly jwtService: JwtService,
    private readonly redisQueue: RedisQueueService,
  ) {}

  handleConnection(client: WebSocket, req: IncomingMessage) {
    try {
      const url = new URL(req.url || '/ws', 'http://localhost');
      const queryToken = url.searchParams.get('token');
      const authHeader = req.headers['authorization'];
      const bearerToken = authHeader?.startsWith('Bearer ') ? authHeader.slice(7) : null;
      const token = queryToken || bearerToken;

      if (!token) {
        client.close(4001, 'Unauthorized: WebSocket JWT required');
        return;
      }

      const secret =
        process.env.JWT_ACCESS_SECRET ||
        process.env.JWT_SECRET ||
        (process.env.NODE_ENV === 'production' ? '' : 'fallback-dev-only-change-in-env');
      if (!secret) {
        client.close(4003, 'Server JWT secret not configured');
        return;
      }
      const payload: any = this.jwtService.verify(token, { secret });

      this.clients.set(client, {
        socket: client,
        userId: payload.sub,
        tenantId: payload.tenantId || null,
        role: payload.role,
      });

      client.send(
        JSON.stringify({
          event: 'ws.connected',
          data: { userId: payload.sub, tenantId: payload.tenantId, role: payload.role },
        }),
      );
    } catch {
      client.close(4003, 'Forbidden: Invalid or expired WebSocket JWT');
    }
  }

  handleDisconnect(client: WebSocket) {
    this.clients.delete(client);
  }

  emitToTenant(tenantId: string, event: string, data: any) {
    const msg = JSON.stringify({ event, data, timestamp: new Date().toISOString() });
    for (const info of this.clients.values()) {
      if ((info.tenantId === tenantId || info.role === 'SUPER_ADMIN') && info.socket.readyState === WebSocket.OPEN) {
        info.socket.send(msg);
      }
    }
    void this.redisQueue.publishRealtimeEvent(tenantId, event, data).catch(() => undefined);
  }

  emitToUser(userId: string, event: string, data: any) {
    const msg = JSON.stringify({ event, data, timestamp: new Date().toISOString() });
    for (const info of this.clients.values()) {
      if (info.userId === userId && info.socket.readyState === WebSocket.OPEN) {
        info.socket.send(msg);
      }
    }
  }

  getConnectedCount(): number {
    return this.clients.size;
  }
}
