/**
 * Minimal Map-backed fake of the D1 surface used by the /api handlers
 * (prepare → bind → run/first). Supports exactly the statement shapes the
 * handlers emit: INSERT (with rate_limits upsert), SELECT ... WHERE col = ?
 * [AND col = ?], UPDATE ... SET, DELETE ... WHERE. Test-only — never imported
 * by runtime code.
 */

type Row = Record<string, unknown>;

interface BoundStmt {
	run(): Promise<{ success: boolean }>;
	first<T = Row>(): Promise<T | null>;
	all(): Promise<{ results: Row[] }>;
}

export class FakeD1 {
	private rows: { table: string; row: Row }[] = [];
	private seq = 1;
	private lastId = 0;
	/** Set to make the next statement throw (simulates D1 outage). */
	nextError: Error | null = null;

	prepare(sql: string): { bind(...args: unknown[]): BoundStmt } {
		const db = this;
		return {
			bind(...args: unknown[]): BoundStmt {
				return {
					async run() {
						db.exec(sql, args);
						return { success: true, meta: { last_row_id: db.lastId } };
					},
					async first<T>() {
						return ((await db.select(sql, args))[0] as T) ?? null;
					},
					async all() {
						return { results: await db.select(sql, args) };
					},
				};
			},
		};
	}

	/** All rows for a table (test assertions). */
	table(name: string): Row[] {
		return this.rows.filter((r) => r.table === name).map((r) => r.row);
	}

	private exec(sql: string, args: unknown[]): void {
		if (this.nextError) {
			const err = this.nextError;
			this.nextError = null;
			throw err;
		}
		const insert = sql.match(/INSERT INTO (\w+)/);
		if (insert) {
			this.insert(insert[1], sql, args);
			return;
		}
		const update = sql.match(/UPDATE (\w+) SET (.+?) WHERE (.+)$/s);
		if (update) {
			const [, tbl, setClause, whereClause] = update;
			const sets = parseAssignments(setClause, args, 0);
			const { offset, conds } = parseWhere(whereClause, args, sets.offset);
			for (const entry of this.rows) {
				if (entry.table !== tbl || !conds.every(([c, , v]) => entry.row[c] === v)) continue;
				for (const [c, v] of sets.entries) entry.row[c] = v;
			}
			return;
		}
		const del = sql.match(/DELETE FROM (\w+) WHERE (.+)$/s);
		if (del) {
			const [, tbl, whereClause] = del;
			const { conds } = parseWhere(whereClause, args, 0);
			this.rows = this.rows.filter(
				(entry) => entry.table !== tbl || !conds.every(([c, , v]) => entry.row[c] === v),
			);
			return;
		}
		throw new Error(`FakeD1: unsupported statement: ${sql}`);
	}

	private insert(tbl: string, sql: string, args: unknown[]): void {
		const cols = (sql.match(/\(([^)]+)\)/)![1] as string).split(',').map((c) => c.trim());
		const valuesClause = sql.slice(sql.indexOf('VALUES'));
		const openParen = valuesClause.indexOf('(');
		const literals = valuesClause
			.slice(openParen + 1, valuesClause.indexOf(')', openParen))
			.split(',')
			.map((v) => v.trim());
		const values: unknown[] = [];
		let argIdx = 0;
		for (const lit of literals) {
			if (lit === '?') values.push(args[argIdx++]);
			else values.push(parseLiteral(lit));
		}
		const row: Row = {};
		cols.forEach((c, i) => (row[c] = values[i]));

		if (tbl === 'rate_limits') {
			const existing = this.rows.find(
				(e) => e.table === tbl && e.row.ip === row.ip && e.row.window_start === row.window_start,
			);
			if (existing) existing.row.count = (existing.row.count as number) + 1;
			else this.rows.push({ table: tbl, row });
			return;
		}
		if (tbl === 'subscribers') row.id = this.seq++;
		this.lastId = row.id as number;
		this.rows.push({ table: tbl, row });
	}

	private async select(sql: string, args: unknown[]): Promise<Row[]> {
		if (this.nextError) {
			const err = this.nextError;
			this.nextError = null;
			throw err;
		}
		const m = sql.match(/SELECT (.+?) FROM (\w+) WHERE (.+)$/s);
		if (!m) throw new Error(`FakeD1: unsupported SELECT: ${sql}`);
		const [, cols, tbl, whereAndOrder] = m;

		// Optional ORDER BY col [ASC|DESC] [LIMIT n] tail.
		let whereClause = whereAndOrder;
		let order: { col: string; desc: boolean } | undefined;
		let limit: number | undefined;
		const om = whereClause.match(/ ORDER BY (\w+)(?: (ASC|DESC))?(?: LIMIT (\d+))?$/);
		if (om) {
			whereClause = whereClause.slice(0, om.index);
			order = { col: om[1], desc: om[2] === 'DESC' };
			if (om[3]) limit = Number(om[3]);
		}

		const { conds } = parseWhere(whereClause, args, 0);
		const wanted = cols.split(',').map((c) => c.trim());
		let results = this.rows
			.filter((entry) => entry.table === tbl && conds.every(([c, op, v]) => compare(entry.row[c], op, v)))
			.map((entry) => Object.fromEntries(wanted.map((c) => [c, entry.row[c]])));
		if (order) {
			results = [...results].sort((a, b) =>
				order!.desc ? (b[order!.col] as number) - (a[order!.col] as number) : 0,
			);
		}
		if (limit !== undefined) results = results.slice(0, limit);
		return results;
	}
}

function parseWhere(
	clause: string,
	args: unknown[],
	argOffset: number,
): { offset: number; conds: [string, string, unknown][] } {
	const conds: [string, string, unknown][] = [];
	let idx = argOffset;
	for (const part of clause.split(' AND ')) {
		const m = part.trim().match(/^(\w+) (=|>|>=|<|<=) (\?|\d+)$/);
		if (!m) throw new Error(`FakeD1: unsupported WHERE clause: ${clause}`);
		conds.push([m[1], m[2], m[3] === '?' ? args[idx++] : Number(m[3])]);
	}
	return { offset: idx, conds };
}

function compare(cell: unknown, op: string, value: unknown): boolean {
	switch (op) {
		case '=':
			return cell === value;
		case '>':
			return (cell as number) > (value as number);
		case '>=':
			return (cell as number) >= (value as number);
		case '<':
			return (cell as number) < (value as number);
		case '<=':
			return (cell as number) <= (value as number);
		default:
			throw new Error(`FakeD1: unsupported operator: ${op}`);
	}
}

function parseAssignments(
	clause: string,
	args: unknown[],
	argOffset: number,
): { offset: number; entries: [string, unknown][] } {
	const entries: [string, unknown][] = [];
	let idx = argOffset;
	for (const part of clause.split(',')) {
		const m = part.trim().match(/^(\w+) = (.+)$/);
		if (!m) throw new Error(`FakeD1: unsupported SET clause: ${clause}`);
		entries.push([m[1], m[2] === '?' ? args[idx++] : parseLiteral(m[2])]);
	}
	return { offset: idx, entries };
}

function parseLiteral(lit: string): unknown {
	if (/^-?\d+(\.\d+)?$/.test(lit)) return Number(lit);
	if (lit === 'true') return 1;
	if (lit === 'false') return 0;
	if (/^'(.*)'$/.test(lit)) return lit.slice(1, -1);
	return lit;
}
