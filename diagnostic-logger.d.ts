export type DiagnosticLevel = "ERROR" | "WARN" | "INFO" | "DEBUG";
export class DiagnosticLogger {
	constructor(adapter: any, getLevel: () => string, options?: { file?: string; fileForLevel?: (level: DiagnosticLevel) => string; maxBytes?: number; rotations?: number });
	log(level: DiagnosticLevel, subsystem: string, event: string, fields?: Record<string, unknown>): Promise<void>;
}
export function isDiagnosticLogPath(path: string): boolean;
