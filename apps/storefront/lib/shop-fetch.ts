import { refreshSession } from "@shared/api-client"

export async function shopFetch(input: string, init?: RequestInit) {
  const response = await fetch(input, init)
  if (response.status !== 401) return response
  const result = await refreshSession()
  if (result === "ok" && (!init?.method || init.method === "GET"))
    return fetch(input, init)
  return response
}
