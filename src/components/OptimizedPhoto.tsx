'use client'
import Image from 'next/image'
import { useState } from 'react'
type Props = { src: string; alt: string; className?: string; width: number; height: number; sizes: string; loading?: 'lazy' | 'eager'; decoding?: 'async' | 'sync' | 'auto' }
export default function OptimizedPhoto({src, alt, className, width, height, sizes, loading = 'lazy', decoding = 'async'}: Props) {
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  const supported = /^https:\/\/wxrzwmbzlmwjyuaiyfis\.supabase\.co\/storage\/v1\/object\/public\/(avatars|portfolio)\//.test(src)
  if (!supported || failedSrc === src) return <img src={src} alt={alt} className={className} loading={loading} decoding={decoding} />
  return <Image src={src} alt={alt} className={className} width={width} height={height} sizes={sizes} loading={loading} decoding={decoding} onError={() => setFailedSrc(src)} />
}
