export function getOneWordStatus(userText: string): string {
  const lower = userText.toLowerCase();
  if (lower.includes('vendi') || lower.includes('venda') || lower.includes('vender') || lower.includes('compra')) {
    return 'Registando...';
  }
  if (lower.includes('gastei') || lower.includes('despesa') || lower.includes('pagar') || lower.includes('paguei') || lower.includes('custo')) {
    return 'Registando...';
  }
  if (lower.includes('dívida') || lower.includes('divida') || lower.includes('cobrar') || lower.includes('deve')) {
    return 'Registando...';
  }
  if (lower.includes('produto') || lower.includes('estoque') || lower.includes('cadastrar') || lower.includes('adicionar') || lower.includes('repor')) {
    return 'Cadastrando...';
  }
  if (lower.includes('relatório') || lower.includes('resumo') || lower.includes('lucro') || lower.includes('balanço') || lower.includes('analisa')) {
    return 'Analisando...';
  }
  if (lower.includes('calcular') || lower.includes('quanto') || lower.includes('soma') || lower.includes('total')) {
    return 'Calculando...';
  }
  if (lower.includes('ajuda') || lower.includes('como') || lower.includes('o que') || lower.includes('qual')) {
    return 'Respondendo...';
  }
  return 'Processando...';
}

export function fileToDataUri(
  file: File
): Promise<{ mimeType: string; data: string; previewUrl: string }> {
  return new Promise((resolve, reject) => {
    const readRawFile = () => {
      const reader = new FileReader();
      reader.readAsDataURL(file);
      reader.onload = () => {
        const result = reader.result as string;
        const [header, data] = result.split(',');
        let mimeType = header.match(/:(.*?);/)?.[1] || file.type || '';
        const lower = file.name.toLowerCase();
        if (!mimeType || mimeType === 'application/octet-stream') {
          if (lower.endsWith('.xlsx')) mimeType = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
          else if (lower.endsWith('.xls')) mimeType = 'application/vnd.ms-excel';
          else if (lower.endsWith('.ods')) mimeType = 'application/vnd.oasis.opendocument.spreadsheet';
          else if (lower.endsWith('.csv')) mimeType = 'text/csv';
          else if (lower.endsWith('.tsv')) mimeType = 'text/tab-separated-values';
          else if (lower.endsWith('.txt')) mimeType = 'text/plain';
          else mimeType = 'application/octet-stream';
        }
        resolve({ mimeType, data, previewUrl: result });
      };
      reader.onerror = (error) => reject(error);
    };

    if (file.type.startsWith('image/')) {
      const img = new Image();
      const url = URL.createObjectURL(file);
      img.onload = () => {
        URL.revokeObjectURL(url);
        const canvas = document.createElement('canvas');
        let width = img.width;
        let height = img.height;
        const maxDim = 1024;

        if (width > maxDim || height > maxDim) {
          if (width > height) {
            height = Math.round((height * maxDim) / width);
            width = maxDim;
          } else {
            width = Math.round((width * maxDim) / height);
            height = maxDim;
          }
        }

        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext('2d');
        if (ctx) {
          ctx.drawImage(img, 0, 0, width, height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.75);
          const [, data] = dataUrl.split(',');
          resolve({ mimeType: 'image/jpeg', data, previewUrl: dataUrl });
          return;
        }
        readRawFile();
      };
      img.onerror = () => {
        URL.revokeObjectURL(url);
        readRawFile();
      };
      img.src = url;
    } else {
      readRawFile();
    }
  });
}

export async function copyTextToClipboard(text: string): Promise<boolean> {
  if (!text) return false;
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below when Clipboard API is blocked in embedded contexts
    }
  }
  if (typeof document === 'undefined') return false;
  try {
    const el = document.createElement('textarea');
    el.value = text;
    el.setAttribute('readonly', '');
    el.style.position = 'fixed';
    el.style.opacity = '0';
    el.style.pointerEvents = 'none';
    document.body.appendChild(el);
    el.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(el);
    return ok;
  } catch {
    return false;
  }
}

