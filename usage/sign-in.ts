export function signIn() {
  const plain = globalThis.fetch
  globalThis.fetch = (address, options) => {
    const toGitHub = new URL(String(address)).origin === 'https://api.github.com'
    return plain(address, toGitHub && process.env.GH_TOKEN ? { ...options, headers: { Authorization: `Bearer ${process.env.GH_TOKEN}` } } : options)
  }
}
