import { afterEach, describe, expect, it } from 'vitest'
import type { InternalAxiosRequestConfig } from 'axios'
import { COMPANY_KEY, TOKEN_KEY, api } from './api'

type Handler = { fulfilled: (c: InternalAxiosRequestConfig) => InternalAxiosRequestConfig }

function runRequestInterceptors(): InternalAxiosRequestConfig {
  const handlers = (api.interceptors.request as unknown as { handlers: Handler[] }).handlers
  let config = { headers: {} } as InternalAxiosRequestConfig
  for (const h of handlers) config = h.fulfilled(config)
  return config
}

describe('API client', () => {
  afterEach(() => localStorage.clear())

  it('sends the bearer token and the active company', () => {
    localStorage.setItem(TOKEN_KEY, 'abc')
    localStorage.setItem(COMPANY_KEY, '7')
    const c = runRequestInterceptors()
    expect(c.headers.Authorization).toBe('Bearer abc')
    expect(c.headers['X-Company-Id']).toBe('7')
  })

  it('sends no auth headers when signed out', () => {
    const c = runRequestInterceptors()
    expect(c.headers.Authorization).toBeUndefined()
    expect(c.headers['X-Company-Id']).toBeUndefined()
  })
})
