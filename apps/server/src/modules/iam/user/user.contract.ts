import { z } from 'zod'

import { zc, zp, zq } from '@/shared/schema/index.ts'

// ─── Response ───

export const UserDto = z.object({
	id: zp.id,
	username: zp.str,
	email: zp.str,
	name: zp.str,
	isActive: zp.bool,
	...zc.AuditBasic.shape,
})
export type UserDto = z.infer<typeof UserDto>

// ─── Filter ───

export const UserFilterDto = z.object({
	...zq.pagination.shape,
	q: zq.search,
	isActive: z.coerce.number().int().min(0).max(1).optional(),
})
export type UserFilterDto = z.infer<typeof UserFilterDto>

// ─── Mutation Base ───

const UserMutationDto = z.object({
	username: zc.strTrim.min(3).max(100),
	email: z.email().max(255),
	name: zc.strTrim.min(1).max(255),
	isActive: z.boolean().default(true),
})

// ─── Create / Update ───

export const UserCreateDto = z.object({
	...UserMutationDto.shape,
	password: z.string().min(8).max(100),
})
export type UserCreateDto = z.infer<typeof UserCreateDto>

export const UserUpdateDto = z.object({
	id: zp.id,
	...UserMutationDto.shape,
})
export type UserUpdateDto = z.infer<typeof UserUpdateDto>

// ─── Reset Password ───

export const UserResetPasswordDto = z.object({
	id: zp.id,
	password: z.string().min(8).max(100),
})
export type UserResetPasswordDto = z.infer<typeof UserResetPasswordDto>

// ─── Self-service ───

export const UserProfileUpdateDto = z.object({
	name: UserMutationDto.shape.name,
	email: UserMutationDto.shape.email,
})
export type UserProfileUpdateDto = z.infer<typeof UserProfileUpdateDto>

export const UserChangePasswordDto = z.object({
	currentPassword: z.string().min(1),
	newPassword: z.string().min(8).max(100),
})
export type UserChangePasswordDto = z.infer<typeof UserChangePasswordDto>

// ─── Cashier PIN (ADR-0023 §2) ───

const Pin = z.string().regex(/^[0-9]{6}$/u, 'PIN must be exactly 6 digits')

/** Sets the caller's PIN, or replaces it; the account password proves it is them. */
export const UserChangePinDto = z.object({
	currentPassword: z.string().min(1),
	pin: Pin,
})
export type UserChangePinDto = z.infer<typeof UserChangePinDto>

export const UserResetPinDto = z.object({
	id: zp.id,
})
export type UserResetPinDto = z.infer<typeof UserResetPinDto>
