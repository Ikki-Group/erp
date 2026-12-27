import { z } from 'zod'

import { endpoint } from '@/config/endpoint.ts'

import { defineMutation, defineQuery, defineResource } from '@/lib/api/index.ts'
import { createSuccessResponseSchema, zc } from '@/lib/validation/index.ts'

import {
	UomConversionCreateDto,
	UomConversionListItemDto,
	UomCreateDto,
	UomDto,
	UomFilterDto,
	UomUpdateDto,
} from './dto/index.ts'

// ─── Conversion Keys ───

const conversionUrls = endpoint.uom.conversion

const conversionKeys = {
	lists: () => [conversionUrls.list] as const,
	list: () => [conversionUrls.list] as const,
}

// ─── Unit Resource (CRUD) ───

export const uomResource = defineResource({
	feature: 'uom',
	resource: 'uom',
	urls: endpoint.uom,
	entitySchema: UomDto,
	filter: UomFilterDto,
	create: UomCreateDto,
	update: UomUpdateDto,
	// Conversion rows carry both units' code and name.
	updateInvalidates: [conversionKeys.lists()],
})

// ─── Conversion Endpoints ───

const conversionList = defineQuery({
	method: 'get',
	url: conversionUrls.list,
	result: createSuccessResponseSchema(z.array(UomConversionListItemDto)),
	queryKey: () => [conversionUrls.list],
})

const conversionCreate = defineMutation({
	method: 'post',
	url: conversionUrls.create,
	body: UomConversionCreateDto,
	result: createSuccessResponseSchema(zc.RecordId),
	invalidates: [conversionKeys.lists(), uomResource.keys.lists()],
})

const conversionRemove = defineMutation({
	method: 'delete',
	url: conversionUrls.remove,
	query: zc.RecordId,
	result: createSuccessResponseSchema(zc.RecordId),
	invalidates: [conversionKeys.lists(), uomResource.keys.lists()],
})

export const conversionResource = {
	keys: conversionKeys,
	list: conversionList,
	create: conversionCreate,
	remove: conversionRemove,
}
