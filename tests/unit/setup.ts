import '@testing-library/jest-dom/vitest';

if (typeof window !== 'undefined' && typeof window.ResizeObserver === 'undefined') {
  class ResizeObserverMock {
    observe(): void {}
    unobserve(): void {}
    disconnect(): void {}
  }
  window.ResizeObserver = ResizeObserverMock;
}

if (typeof Range !== 'undefined' && typeof Range.prototype.getClientRects !== 'function') {
  const emptyRect = {
    x: 0,
    y: 0,
    top: 0,
    left: 0,
    bottom: 0,
    right: 0,
    width: 0,
    height: 0,
    toJSON: () => ({}),
  } as DOMRect;

  Range.prototype.getClientRects = () => ({
    length: 0,
    item: () => null,
    [Symbol.iterator]: () => ([] as DOMRect[])[Symbol.iterator](),
  });
  Range.prototype.getBoundingClientRect = () => emptyRect;
}

if (typeof HTMLCanvasElement !== 'undefined') {
  const noopContext = {
    setTransform: () => {},
    clearRect: () => {},
    beginPath: () => {},
    arc: () => {},
    fill: () => {},
    fillStyle: '',
    globalAlpha: 1,
  } as unknown as CanvasRenderingContext2D;

  HTMLCanvasElement.prototype.getContext = (() =>
    noopContext) as unknown as typeof HTMLCanvasElement.prototype.getContext;
}
