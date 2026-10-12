/** Davet linkini panoya kopyalar (olmazsa kutuda gösterir). */
export async function copyInvite(code: string): Promise<void> {
  const url = `${location.origin}/?oda=${code}`;
  try {
    await navigator.clipboard.writeText(url);
  } catch {
    window.prompt('Linki kopyala:', url);
  }
}
