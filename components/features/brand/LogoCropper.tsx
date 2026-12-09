"use client";

import { useEffect, useRef, useState } from "react";
import { Upload } from "lucide-react";
import { toast } from "sonner";
import { Modal } from "@/components/ui/Modal";
import { Button } from "@/components/ui/Button";

const OUT = 256;
const MAX_BYTES = 3 * 1024 * 1024;

/** Envia e recorta o logo em quadrado (zoom + posição), salvando em 256×256 PNG */
export function LogoUpload({ onChange }: { onChange: (dataUrl: string) => void }) {
  const input = useRef<HTMLInputElement>(null);
  const [src, setSrc] = useState<string | null>(null);
  return (
    <>
      <input
        ref={input}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/svg+xml"
        className="sr-only"
        aria-label="Escolher arquivo do logo"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (!f) return;
          if (f.size > MAX_BYTES) return toast.error("Imagem grande demais. Use até 3 MB.");
          const r = new FileReader();
          r.onload = () => setSrc(String(r.result));
          r.readAsDataURL(f);
        }}
      />
      <Button type="button" variant="secondary" icon={<Upload className="h-4 w-4" strokeWidth={1.75} />} onClick={() => input.current?.click()}>
        Enviar logo
      </Button>
      {src && (
        <CropModal
          src={src}
          onClose={() => setSrc(null)}
          onDone={(d) => {
            onChange(d);
            setSrc(null);
          }}
        />
      )}
    </>
  );
}

function CropModal({ src, onClose, onDone }: { src: string; onClose: () => void; onDone: (d: string) => void }) {
  const [zoom, setZoom] = useState(1);
  const [x, setX] = useState(0);
  const [y, setY] = useState(0);
  const [img, setImg] = useState<HTMLImageElement | null>(null);
  const canvas = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const i = new Image();
    i.onload = () => setImg(i);
    i.src = src;
  }, [src]);

  useEffect(() => {
    const cv = canvas.current;
    if (!cv || !img) return;
    const ctx = cv.getContext("2d")!;
    ctx.clearRect(0, 0, OUT, OUT);
    const side = Math.min(img.width, img.height) / zoom;
    const sx = (img.width - side) / 2 + (x / 100) * (img.width - side) * 0.5;
    const sy = (img.height - side) / 2 + (y / 100) * (img.height - side) * 0.5;
    ctx.drawImage(img, Math.max(0, sx), Math.max(0, sy), side, side, 0, 0, OUT, OUT);
  }, [img, zoom, x, y]);

  return (
    <Modal
      open
      onClose={onClose}
      size="sm"
      title="Recortar o logo"
      description="Ajuste até o logo ficar bem enquadrado no quadrado."
      footer={
        <>
          <Button variant="secondary" onClick={onClose}>
            Cancelar
          </Button>
          <Button variant="primary" onClick={() => canvas.current && onDone(canvas.current.toDataURL("image/png"))}>
            Usar este recorte
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex justify-center gap-4">
          <canvas ref={canvas} width={OUT} height={OUT} className="h-40 w-40 rounded-[16px] border border-[var(--line-light)] bg-white" aria-label="Prévia do recorte" role="img" />
        </div>
        {(
          [
            ["Zoom", zoom, setZoom, 1, 4, 0.05],
            ["Horizontal", x, setX, -100, 100, 1],
            ["Vertical", y, setY, -100, 100, 1],
          ] as const
        ).map(([label, v, setV, min, max, step]) => (
          <label key={label} className="block text-[14px] text-ink-soft">
            {label}
            <input type="range" min={min} max={max} step={step} value={v} onChange={(e) => setV(Number(e.target.value))} className="mt-1 w-full accent-[var(--color-brand)]" />
          </label>
        ))}
      </div>
    </Modal>
  );
}
