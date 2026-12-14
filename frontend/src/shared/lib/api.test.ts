import { afterEach, describe, expect, it } from 'vitest'
import type { InternalAxiosRequestConfig } from 'axios'
import { COMPANY_KEY, api, sessionStore } from './api'

type Handler = { fulfilled: (c: InternalAxiosRequestConfig) => InternalAxiosRequestConfig }

function runRequestInterceptors(): InternalAxiosRequestConfig {
  const handlers = (api.interceptors.request as unknown as { handlers: Handler[] }).handlers
  let config = { headers: {} } as InternalAxiosRequestConfig
  for (const h of handlers) config = h.fulfilled(config)
  return config
}

describe('API client', () => {
  afterEach(() => localStorage.clear())

  it('sends cookies with the XHR marker and never a bearer token from storage', () => {
    expect(api.defaults.withCredentials).toBe(true)
    expect(api.defaults.headers['X-Requested-With']).toBe('XMLHttpRequest')
    localStorage.setItem('erp_token', 'abc') // a value left by an old version is ignored
    localStorage.setItem(COMPANY_KEY, '7')
    const c = runRequestInterceptors()
    expect(c.headers.Authorization).toBeUndefined()
    expect(c.headers['X-Company-Id']).toBe('7')
  })

  it('keeps only a non-secret signed-in hint and clears old tokens', () => {
    sessionStore.markSignedIn(3)
    expect(sessionStore.isSignedIn()).toBe(true)
    expect(localStorage.getItem(COMPANY_KEY)).toBe('3')
    localStorage.setItem('erp_token', 'abc')
    sessionStore.clear()
    expect(sessionStore.isSignedIn()).toBe(false)
    expect(localStorage.getItem('erp_token')).toBeNull()
  })

  it('sends no company header when signed out', () => {
    const c = runRequestInterceptors()
    expect(c.headers['X-Company-Id']).toBeUndefined()
  })
})
