import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsEnum, IsNotEmpty, IsOptional, IsString, MinLength } from 'class-validator';
import { InstitutionType } from '@prisma/client';

export class CreateInstitutionDto {
  @ApiProperty({ example: 'Kanchi Vidya Mandir' })
  @IsString()
  @IsNotEmpty()
  name: string;

  @ApiProperty({ example: 'KVM-TN-001' })
  @IsString()
  @IsNotEmpty()
  code: string;

  @ApiProperty({ enum: InstitutionType, example: InstitutionType.CBSE_SCHOOL })
  @IsEnum(InstitutionType)
  @IsNotEmpty()
  type: InstitutionType;

  @ApiPropertyOptional()
  @IsEmail()
  @IsOptional()
  email?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  phone?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  address?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  city?: string;

  @ApiPropertyOptional()
  @IsString()
  @IsOptional()
  state?: string;
}

export class RegisterOnboardingDto {
  @IsString()
  @IsNotEmpty()
  institutionName: string;

  @IsString()
  @IsNotEmpty()
  institutionCode: string;

  @IsString()
  @IsNotEmpty()
  slug: string;

  @IsString()
  @IsOptional()
  category?: string;

  @IsEnum(InstitutionType)
  type: InstitutionType;

  @IsString()
  @IsOptional()
  boardType?: string;

  @IsEmail()
  adminEmail: string;

  @IsString()
  @MinLength(10)
  adminPassword: string;

  @IsString()
  @IsNotEmpty()
  adminFirstName: string;

  @IsString()
  @IsNotEmpty()
  adminLastName: string;

  @IsString()
  @IsOptional()
  phone?: string;

  @IsString()
  @IsOptional()
  address?: string;

  @IsString()
  @IsOptional()
  city?: string;

  @IsString()
  @IsOptional()
  state?: string;

  @IsString()
  @IsOptional()
  planCode?: string;

  @IsString()
  @IsOptional()
  billingCycle?: string;
}
