/* The small part of the Cloudflare API that this Worker uses. */
export interface D1Result<T = any> { results: T[]; meta: { changes: number } }
export interface D1Stmt { bind(...v: unknown[]): D1Stmt; first<T = any>(): Promise<T | null>; all<T = any>(): Promise<D1Result<T>>; run(): Promise<D1Result> }
export interface D1 { prepare(sql: string): D1Stmt; batch(s: D1Stmt[]): Promise<D1Result[]> }
export interface R2Obj { key: string; size: number; body: ReadableStream; arrayBuffer(): Promise<ArrayBuffer> }
export interface R2Part { partNumber: number; etag: string }
export interface R2Multi { uploadId: string; uploadPart(n: number, v: ArrayBuffer | Uint8Array): Promise<R2Part>; complete(p: R2Part[]): Promise<unknown>; abort(): Promise<void> }
export interface R2 {
  get(k: string): Promise<R2Obj | null>; put(k: string, v: ArrayBuffer | Uint8Array, o?: object): Promise<unknown>; delete(k: string | string[]): Promise<void>;
  list(o: { prefix?: string; cursor?: string; limit?: number }): Promise<{ objects: { key: string; size: number; uploaded?: Date }[]; truncated: boolean; cursor?: string }>;
  createMultipartUpload(k: string, o?: object): Promise<R2Multi>; resumeMultipartUpload(k: string, id: string): R2Multi;
}
export interface Env { DB: D1; FILES?: R2; APP_SECRET: string; SITE_URL: string; EXTRA_ORIGINS?: string }
export interface Ctx { waitUntil(p: Promise<unknown>): void }
