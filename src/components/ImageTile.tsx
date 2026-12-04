import { useEffect, useRef, useState } from 'react';
import {
  Image,
  PixelRatio,
  Pressable,
  StyleSheet,
  Text,
  View,
  type LayoutChangeEvent,
} from 'react-native';
import { Spinner } from '@sudobility/components-rn';
import Svg, { Path } from 'react-native-svg';

/** Pre-localized labels for the tile's affordances. */
export interface ImageTileLabels {
  selected: string;
  select: string;
  view: string;
  download: string;
  unavailable: string;
}

const DEFAULT_LABELS: ImageTileLabels = {
  selected: 'Selected',
  select: 'Select',
  view: 'View',
  download: 'Download',
  unavailable: 'Image unavailable',
};

const styles = StyleSheet.create({
  box: {
    position: 'relative',
    width: '100%',
    aspectRatio: 3 / 4,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
    borderRadius: 8,
    backgroundColor: '#f1f5f9',
  },
  selectedBox: { borderWidth: 2, borderColor: '#2563eb' },
  fill: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    bottom: 0,
    height: '100%',
    width: '100%',
  },
  caption: {
    position: 'absolute',
    bottom: 6,
    left: 6,
    borderRadius: 4,
    backgroundColor: 'rgba(0,0,0,0.6)',
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  captionText: { fontSize: 11, fontWeight: '500', color: '#ffffff' },
  check: {
    position: 'absolute',
    left: 8,
    top: 8,
    height: 24,
    width: 24,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 12,
    backgroundColor: '#2563eb',
  },
  download: {
    position: 'absolute',
    right: 8,
    top: 8,
    height: 32,
    width: 32,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 6,
    backgroundColor: 'rgba(0,0,0,0.6)',
  },
  unavailable: { fontSize: 13, color: '#6b7280' },
});

/**
 * Presentational image tile — the native mirror of the web ImageTile. It measures its own box via `onLayout`
 * and asks the caller for the (downscaled) image uri via `loadThumbnail(width,height,dpr)`; it owns the render
 * but does NO network/byte work. The app passes a `loadThumbnail` that fetches authed bytes through the client
 * and returns a `data:`/`file:` uri, and a themed `onDownload`.
 */
export function ImageTile({
  imageId,
  loadThumbnail,
  alt,
  label,
  selected,
  onSelect,
  onClick,
  onDownload,
  downloading,
  labels,
}: {
  imageId: string;
  loadThumbnail: (
    width: number,
    height: number,
    dpr: number
  ) => Promise<string>;
  alt: string;
  label?: string;
  selected?: boolean;
  onSelect?: () => void;
  onClick?: () => void;
  onDownload?: () => void;
  downloading?: boolean;
  labels?: Partial<ImageTileLabels>;
}) {
  const l = { ...DEFAULT_LABELS, ...labels };
  const [tileSize, setTileSize] = useState({ width: 0, height: 0 });
  const [uri, setUri] = useState<string | null>(null);
  const [error, setError] = useState(false);
  const loadRef = useRef(loadThumbnail);
  loadRef.current = loadThumbnail;

  const onLayout = (e: LayoutChangeEvent) => {
    const w = Math.ceil(e.nativeEvent.layout.width);
    const h = Math.ceil(e.nativeEvent.layout.height);
    if (w > 0 && h > 0) {
      setTileSize(prev =>
        w > prev.width || h > prev.height
          ? { width: Math.max(w, prev.width), height: Math.max(h, prev.height) }
          : prev
      );
    }
  };

  useEffect(() => {
    if (!tileSize.width || !tileSize.height) return;
    let cancelled = false;
    setUri(null);
    setError(false);
    loadRef
      .current(tileSize.width, tileSize.height, PixelRatio.get())
      .then(prepared => {
        if (!cancelled) setUri(prepared);
      })
      .catch(() => {
        if (!cancelled) setError(true);
      });
    return () => {
      cancelled = true;
    };
  }, [imageId, tileSize.width, tileSize.height]);

  const activate = onSelect ?? onClick;
  const a11y = onSelect ? (selected ? l.selected : l.select) : l.view;

  return (
    <View
      onLayout={onLayout}
      style={[styles.box, selected ? styles.selectedBox : null]}
    >
      {uri ? (
        <>
          {activate ? (
            <Pressable
              onPress={activate}
              accessibilityRole='button'
              accessibilityState={
                onSelect ? { selected: !!selected } : undefined
              }
              accessibilityLabel={a11y}
              style={styles.fill}
            >
              <Image
                source={{ uri }}
                accessibilityLabel={alt}
                resizeMode='cover'
                style={styles.fill}
              />
            </Pressable>
          ) : (
            <Image
              source={{ uri }}
              accessibilityLabel={alt}
              resizeMode='cover'
              style={styles.fill}
            />
          )}
          {label ? (
            <View style={styles.caption}>
              <Text style={styles.captionText}>{label}</Text>
            </View>
          ) : null}
          {selected ? (
            <View style={styles.check}>
              <Svg
                width={14}
                height={14}
                viewBox='0 0 24 24'
                fill='none'
                stroke='#ffffff'
                strokeWidth={3}
              >
                <Path
                  d='m5 13 4 4L19 7'
                  strokeLinecap='round'
                  strokeLinejoin='round'
                />
              </Svg>
            </View>
          ) : null}
          {onDownload ? (
            <Pressable
              onPress={onDownload}
              disabled={downloading}
              accessibilityRole='button'
              accessibilityLabel={l.download}
              style={styles.download}
            >
              {downloading ? (
                <Spinner size='small' />
              ) : (
                <Svg
                  width={16}
                  height={16}
                  viewBox='0 0 24 24'
                  fill='none'
                  stroke='#ffffff'
                  strokeWidth={2}
                >
                  <Path
                    d='M12 3v12'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  />
                  <Path
                    d='m7 12 5 5 5-5'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  />
                  <Path
                    d='M5 21h14'
                    strokeLinecap='round'
                    strokeLinejoin='round'
                  />
                </Svg>
              )}
            </Pressable>
          ) : null}
        </>
      ) : error ? (
        <Text style={styles.unavailable}>{l.unavailable}</Text>
      ) : (
        <Spinner size='default' />
      )}
    </View>
  );
}
