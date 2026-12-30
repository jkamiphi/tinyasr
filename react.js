'use client'

import { useEffect, useState } from 'react'
import { createTinyASR } from './index.js'

export function useTinyASR({ assetsUrl } = {}) {
  const [current, setCurrent] = useState(null)

  useEffect(() => {
    const sdk = createTinyASR({ assetsUrl })
    setCurrent({ assetsUrl, sdk })
    return () => sdk.dispose()
  }, [assetsUrl])

  return current && current.assetsUrl === assetsUrl ? current.sdk : null
}
