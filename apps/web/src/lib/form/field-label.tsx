const OPTIONAL_SUFFIX = /^(.*\S)\s+\(optional\)$/u

/** Field label text with a trailing " (optional)" rendered muted. The text content (accessible name) is unchanged. */
export function FieldLabelText({ label }: { label: string }) {
	const base = OPTIONAL_SUFFIX.exec(label)?.[1]
	if (base === undefined) return label
	return (
		<>
			{base} <span className="font-normal text-muted-foreground">(optional)</span>
		</>
	)
}
