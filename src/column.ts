export function column(i: number): string {
  return (
    (i >= 26 ? column(Math.floor(i / 26) - 1) : '') +
    String.fromCharCode(65 + (i % 26))
  )
}
