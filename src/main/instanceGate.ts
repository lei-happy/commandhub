let reveal: (() => void) | null = null
let pending = false

export function notifySecondInstance(): void {
  if (reveal) {
    reveal()
    return
  }
  pending = true
}

export function bindInstanceReveal(next: () => void): void {
  reveal = next
  if (pending) {
    pending = false
    next()
  }
}
