function csvCell(value: string) {
	const protectedValue = /^[\t\r\n]/.test(value) || /^[=+@-]/.test(value.normalize('NFKC').trimStart())
		? "'" + value : value;
	return '"' + protectedValue.replaceAll('"', '""') + '"';
}

export function registrationCsv(entries: { name: string; email: string; created_at: Date }[]) {
	const lines = ['Name,Email,Received'];
	for (const entry of entries) {
		lines.push([entry.name, entry.email, entry.created_at.toISOString()].map(csvCell).join(','));
	}
	return '\uFEFF' + lines.join('\r\n') + '\r\n';
}
