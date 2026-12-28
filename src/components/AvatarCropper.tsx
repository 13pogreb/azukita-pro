'use client'

import { toast } from '@/components/ui/Toaster'
import { useCallback, useState } from 'react'
import Cropper, { type Area } from 'react-easy-crop'

interface AvatarCropperProps {
  imageSrc: string
  onCancel: () => void
  onConfirm: (file: File) => void | Promise<void>
}

const OUTPUT_SIZE = 600

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image()
    img.onload = () => resolve(img)
    img.onerror = () => reject(new Error('Не удалось открыть фото'))
    img.src = src
  })
}

// Вырезает выбранный квадрат из фото и возвращает его как JPEG
async function cropToFile(imageSrc: string, area: Area): Promise<File> {
  const img = await loadImage(imageSrc)
  const canvas = document.createElement('canvas')
  canvas.width = OUTPUT_SIZE
  canvas.height = OUTPUT_SIZE
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Браузер не поддерживает обрезку фото')
  ctx.fillStyle = '#ffffff'
  ctx.fillRect(0, 0, OUTPUT_SIZE, OUTPUT_SIZE)
  ctx.drawImage(img, area.x, area.y, area.width, area.height, 0, 0, OUTPUT_SIZE, OUTPUT_SIZE)

  const blob = await new Promise<Blob | null>((resolve) =>
    canvas.toBlob(resolve, 'image/jpeg', 0.9)
  )
  if (!blob) throw new Error('Не удалось подготовить фото')
  return new File([blob], 'avatar.jpg', { type: 'image/jpeg' })
}

// Окно, в котором пользователь сам двигает и приближает фото внутри кружка
export default function AvatarCropper({ imageSrc, onCancel, onConfirm }: AvatarCropperProps) {
  const [crop, setCrop] = useState({ x: 0, y: 0 })
  const [zoom, setZoom] = useState(1)
  const [area, setArea] = useState<Area | null>(null)
  const [busy, setBusy] = useState(false)

  const onCropComplete = useCallback((_: Area, areaPixels: Area) => {
    setArea(areaPixels)
  }, [])

  const handleConfirm = async () => {
    if (!area) return
    setBusy(true)
    try {
      const file = await cropToFile(imageSrc, area)
      await onConfirm(file)
    } catch (error: unknown) {
      const msg = error instanceof Error ? error.message : 'Ошибка обработки фото'
      toast(msg, true)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
      <div className="w-full max-w-md bg-zinc-900 border border-zinc-800 rounded-3xl p-6 space-y-5 shadow-2xl">
        <h3 className="text-sm uppercase tracking-widest text-amber-400 font-semibold">
          Расположение фото
        </h3>
        <p className="text-xs text-zinc-400">
          Перетащите фото и приблизьте его, чтобы лицо было по центру кружка.
        </p>

        <div className="relative w-full aspect-square bg-zinc-950 rounded-2xl overflow-hidden">
          <Cropper
            image={imageSrc}
            crop={crop}
            zoom={zoom}
            aspect={1}
            cropShape="round"
            showGrid={false}
            onCropChange={setCrop}
            onZoomChange={setZoom}
            onCropComplete={onCropComplete}
          />
        </div>

        <label className="flex items-center gap-3 text-xs text-zinc-400">
          Масштаб
          <input
            type="range"
            min={1}
            max={4}
            step={0.05}
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
            className="flex-1 accent-amber-500"
          />
        </label>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="px-5 py-2.5 bg-zinc-800 hover:bg-zinc-700 text-zinc-200 text-xs uppercase tracking-wider rounded-xl transition border border-zinc-700 disabled:opacity-50"
          >
            Отмена
          </button>
          <button
            type="button"
            onClick={handleConfirm}
            disabled={busy || !area}
            className="px-5 py-2.5 bg-amber-500 hover:bg-amber-400 text-black text-xs uppercase tracking-wider font-semibold rounded-xl transition disabled:opacity-50"
          >
            {busy ? 'Сохранение...' : 'Сохранить фото'}
          </button>
        </div>
      </div>
    </div>
  )
}
