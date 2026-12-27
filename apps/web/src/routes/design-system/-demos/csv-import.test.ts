import { describe, expect, it } from 'vitest'

import { csvCell, parseCsv } from './csv-import'

describe('csv import helpers', () => {
	it('parses quoted commas, doubled quotes, CRLF and a trailing blank line', () => {
		expect(parseCsv('a,b\r\n"x, y","say ""hi"""\r\n\r\n')).toEqual([
			['a', 'b'],
			['x, y', 'say "hi"'],
		])
	})
	it('neutralises spreadsheet formulas but leaves negative numbers alone', () => {
		expect(csvCell('=SUM(1)')).toBe("'=SUM(1)")
		expect(csvCell('@cmd')).toBe("'@cmd")
		expect(csvCell('-1')).toBe('-1')
		expect(csvCell('a,b')).toBe('"a,b"')
	})
})
