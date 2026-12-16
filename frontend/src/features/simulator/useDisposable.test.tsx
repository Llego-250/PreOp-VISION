import { StrictMode } from 'react';
import { renderHook } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useDisposable } from './useDisposable';

class Resource {
  disposed = false;
  dispose() {
    this.disposed = true;
  }
}

describe('useDisposable', () => {
  it('gives a live resource under StrictMode, which mounts, cleans up and mounts again', () => {
    const created: Resource[] = [];
    const create = () => {
      const r = new Resource();
      created.push(r);
      return r;
    };

    const { result } = renderHook(() => useDisposable(create), { wrapper: StrictMode });

    expect(result.current).not.toBeNull();
    expect(result.current?.disposed).toBe(false);
    // Every resource except the one in use was freed.
    expect(created.filter((r) => !r.disposed)).toEqual([result.current]);
  });

  it('frees the resource on unmount', () => {
    const create = () => new Resource();
    const { result, unmount } = renderHook(() => useDisposable(create));
    const resource = result.current;

    unmount();

    expect(resource?.disposed).toBe(true);
  });

  it('replaces the resource when the factory changes', () => {
    const { result, rerender } = renderHook(({ create }) => useDisposable(create), {
      initialProps: { create: () => new Resource() },
    });
    const first = result.current;

    rerender({ create: () => new Resource() });

    expect(first?.disposed).toBe(true);
    expect(result.current).not.toBe(first);
    expect(result.current?.disposed).toBe(false);
  });
});
