type Level = 'info' | 'warn' | 'error';

function emit(level: Level, event: string, fields?: Record<string, unknown>): void {
  const entry = JSON.stringify({ level, event, ...fields, ts: Date.now() });
  if (level === 'error') {
    console.error(entry);
  } else if (level === 'warn') {
    console.warn(entry);
  } else {
    console.log(entry);
  }
}

export const log = {
  info: (event: string, fields?: Record<string, unknown>) => emit('info', event, fields),
  warn: (event: string, fields?: Record<string, unknown>) => emit('warn', event, fields),
  error: (event: string, fields?: Record<string, unknown>) => emit('error', event, fields),
};

export function shortId(id: string): string {
  return id.slice(0, 8);
}
