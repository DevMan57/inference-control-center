import type {
  HFSearchParams,
  HFModelSummary,
  HFModelDetail,
  HFModelConfig
} from '../../shared/types'
import { DatabaseService } from './database'

const HF_API = 'https://huggingface.co/api'

export class HuggingFaceService {
  private static _instance: HuggingFaceService
  static getInstance(): HuggingFaceService {
    if (!HuggingFaceService._instance) {
      HuggingFaceService._instance = new HuggingFaceService()
    }
    return HuggingFaceService._instance
  }

  private headers(token?: string): Record<string, string> {
    const h: Record<string, string> = { 'Content-Type': 'application/json' }
    const t = token ?? DatabaseService.getInstance().getSettings().hfToken
    if (t) h['Authorization'] = `Bearer ${t}`
    return h
  }

  async search(params: HFSearchParams): Promise<HFModelSummary[]> {
    const url = new URL(`${HF_API}/models`)
    url.searchParams.set('search', params.query)
    url.searchParams.set('limit', String(params.limit ?? 20))
    url.searchParams.set('full', 'false')
    if (params.filter) url.searchParams.set('filter', params.filter)
    if (params.sort) url.searchParams.set('sort', params.sort)

    const res = await fetch(url.toString(), { headers: this.headers(params.token) })
    if (!res.ok) throw new Error(`HF search failed: ${res.status} ${res.statusText}`)

    const data = (await res.json()) as Array<Record<string, unknown>>
    return data.map(this.mapSummary)
  }

  async getModelDetail(modelId: string, token?: string): Promise<HFModelDetail> {
    const db = DatabaseService.getInstance()
    const cached = db.getHFCache(modelId)
    if (cached) return cached as HFModelDetail

    const url = `${HF_API}/models/${encodeURIComponent(modelId)}`
    const res = await fetch(url, { headers: this.headers(token) })
    if (!res.ok) {
      if (res.status === 401) throw new Error('Unauthorized — model may require HF token')
      if (res.status === 403) throw new Error('Forbidden — model is gated. Provide a HF token with access.')
      if (res.status === 404) throw new Error(`Model not found: ${modelId}`)
      throw new Error(`HF API error: ${res.status} ${res.statusText}`)
    }

    const raw = (await res.json()) as Record<string, unknown>
    const detail = this.mapDetail(raw)

    // Try to fetch config.json for architecture info
    try {
      const configUrl = `https://huggingface.co/${encodeURIComponent(modelId)}/resolve/main/config.json`
      const cfgRes = await fetch(configUrl, { headers: this.headers(token) })
      if (cfgRes.ok) {
        detail.config = (await cfgRes.json()) as HFModelConfig
      }
    } catch {
      // config not available — not critical
    }

    db.setHFCache(modelId, detail)
    return detail
  }

  private mapSummary = (raw: Record<string, unknown>): HFModelSummary => ({
    id: String(raw.id ?? raw.modelId ?? ''),
    modelId: String(raw.modelId ?? raw.id ?? ''),
    author: String(raw.author ?? ''),
    tags: Array.isArray(raw.tags) ? (raw.tags as string[]) : [],
    pipeline_tag: raw.pipeline_tag as string | undefined,
    downloads: raw.downloads as number | undefined,
    likes: raw.likes as number | undefined,
    private: Boolean(raw.private),
    gated: (raw.gated as boolean | 'auto' | 'manual') ?? false,
    lastModified: String(raw.lastModified ?? raw.updatedAt ?? ''),
    cardData: raw.cardData as HFModelSummary['cardData']
  })

  private mapDetail = (raw: Record<string, unknown>): HFModelDetail => ({
    ...this.mapSummary(raw),
    siblings: Array.isArray(raw.siblings)
      ? (raw.siblings as Array<Record<string, unknown>>).map((s) => ({
          rfilename: String(s.rfilename ?? ''),
          size: s.size as number | undefined,
          blobId: s.blobId as string | undefined
        }))
      : [],
    config: raw.config as HFModelConfig | undefined,
    transformersInfo: raw.transformersInfo as HFModelDetail['transformersInfo'],
    safetensors: raw.safetensors as HFModelDetail['safetensors']
  })

  /** Infer parameter count hint from model id or safetensors info */
  static estimateParams(detail: HFModelDetail): number | null {
    // From safetensors
    if (detail.safetensors?.total) return detail.safetensors.total

    // From model id patterns like "7b", "13b", "70b", "1.5b"
    const m = detail.id.toLowerCase().match(/[_\-](\d+(?:\.\d+)?)\s*b(?:[_\-\s]|$)/)
    if (m) return parseFloat(m[1]) * 1e9

    return null
  }

  /** Estimate minimum VRAM in GB for the model at given dtype */
  static estimateVRAM(params: number, dtype: string): number {
    const bytesPerParam =
      dtype === 'float32' ? 4 : dtype === 'float16' || dtype === 'bfloat16' ? 2 : dtype === 'int8' ? 1 : dtype === 'int4' || dtype === '4bit' ? 0.5 : 2
    return (params * bytesPerParam) / 1e9
  }
}
