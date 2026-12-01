import { useCallback, useEffect, useRef, useState } from 'react'

interface ApiState<T> {
  data: T | null
  error: string | null
  loading: boolean
  refetch: () => void
}

/**
 * Small data-fetching hook that keeps the previous render visible during
 * refetches (avoids skeleton flash) and cancels state updates on unmount.
 */
export function useApi<T>(key: string, fetcher: () => Promise<T>): ApiState<T> {
  const [data, setData] = useState<T | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)
  const [nonce, setNonce] = useState(0)
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher
  const aliveRef = useRef(true)

  useEffect(() => {
    aliveRef.current = true
    return () => {
      aliveRef.current = false
    }
  }, [])

  useEffect(() => {
    let active = true
    setLoading(true)
    setError(null)
    fetcherRef
      .current()
      .then((result) => {
        if (active && aliveRef.current) setData(result)
      })
      .catch((err: unknown) => {
        if (active && aliveRef.current) {
          setError(err instanceof Error ? err.message : 'Something went wrong')
        }
      })
      .finally(() => {
        if (active && aliveRef.current) setLoading(false)
      })
    return () => {
      active = false
    }
  }, [key, nonce])

  const refetch = useCallback(() => setNonce((value) => value + 1), [])
  return { data, error, loading, refetch }
}
