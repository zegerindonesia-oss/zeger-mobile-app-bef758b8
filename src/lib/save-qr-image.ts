/** Use a same-origin blob rather than navigating to a cross-origin image. */
export async function prepareQrImage(url: string): Promise<File> {
  const response = await fetch(url);
  if (!response.ok) throw new Error('Gambar QR belum dapat dimuat');
  const blob = await response.blob();
  return new File([blob], 'QRIS-Zeger.jpeg', { type: blob.type || 'image/jpeg' });
}

/** Call directly from the tap handler with a preloaded file to preserve iOS activation. */
export async function saveQrImage(file: File): Promise<'shared' | 'downloaded'> {
  if (navigator.canShare?.({ files: [file] }) && navigator.share) {
    await navigator.share({ files: [file], title: 'QRIS Zeger' });
    return 'shared';
  }
  const url = URL.createObjectURL(file);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = file.name;
  document.body.appendChild(anchor);
  anchor.click();
  anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
  return 'downloaded';
}