// Opens a HEIC photo off the main thread. The decoder is libheif (LGPL-3.0), loaded unchanged as its own file.
self.onmessage = (e) => {
  try {
    importScripts(e.data.library);
    const decoder = new (self.libheif().HeifDecoder)();
    const image = decoder.decode(e.data.bytes)[0];
    if (!image) throw new Error('none');
    const width = image.get_width(), height = image.get_height();
    if (width * height > 60e6) return self.postMessage({ error: 'large' });
    image.display({ data: new Uint8ClampedArray(width * height * 4), width, height }, (out) => {
      if (!out) return self.postMessage({ error: 'none' });
      self.postMessage({ data: out.data, width, height }, [out.data.buffer]);
    });
  } catch (err) {
    self.postMessage({ error: 'none' });
  }
};
