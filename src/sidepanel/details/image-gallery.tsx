import {Carousel} from '@mantine/carousel';
import {lazy, Suspense, useState} from 'react';
import {isBrowserLoadable} from '../../util/gedcom_util';
import {WrappedImage} from './wrapped-image';

// Loaded on first use so the lightbox does not weigh down the initial bundle.
const ImageLightbox = lazy(() => import('./image-lightbox'));

export interface Image {
  url: string;
  filename: string;
  title?: string;
}

interface Props {
  images: Image[];
}

/** Removes images that point to the same file (e.g. repeated OBJE links). */
function dedupe(images: Image[]): Image[] {
  const seen = new Set<string>();
  return images.filter((image) => {
    if (seen.has(image.url)) {
      return false;
    }
    seen.add(image.url);
    return true;
  });
}

/**
 * Shows images in a swipeable carousel so that many images take no more
 * space than one. A single image is shown without any carousel controls.
 */
export function ImageGallery(props: Props) {
  const [openIndex, setOpenIndex] = useState<number>(-1);
  const images = dedupe(props.images);
  if (images.length === 0) {
    return null;
  }
  // Images that cannot be loaded by the browser are shown as placeholders in
  // the gallery but are left out of the enlarged view.
  const viewable = images.filter((image) => isBrowserLoadable(image.url));
  const open = (image: Image) => setOpenIndex(viewable.indexOf(image));
  const lightbox = openIndex >= 0 && (
    <Suspense fallback={null}>
      <ImageLightbox
        images={viewable}
        index={openIndex}
        onClose={() => setOpenIndex(-1)}
      />
    </Suspense>
  );

  if (images.length === 1) {
    const image = images[0];
    return (
      <>
        <WrappedImage
          url={image.url}
          filename={image.filename}
          title={image.title}
          onOpen={() => open(image)}
        />
        {lightbox}
      </>
    );
  }
  return (
    <>
      <Carousel
        withIndicators
        slideSize="100%"
        slideGap="sm"
        align="center"
        className="image-gallery"
        data-testid="image-gallery"
        styles={{
          root: {paddingBottom: 4},
          indicators: {bottom: 0},
          indicator: {backgroundColor: 'rgba(0, 0, 0, 0.4)'},
          control: {
            backgroundColor: 'rgba(255, 255, 255, 0.85)',
            border: '1px solid rgba(0, 0, 0, 0.2)',
            color: 'rgba(0, 0, 0, 0.7)',
          },
        }}
      >
        {images.map((image, index) => (
          <Carousel.Slide
            key={`${image.url}-${index}`}
            style={{
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'center',
              paddingBottom: 20,
            }}
          >
            <WrappedImage
              url={image.url}
              filename={image.filename}
              title={image.title}
              onOpen={() => open(image)}
            />
          </Carousel.Slide>
        ))}
      </Carousel>
      {lightbox}
    </>
  );
}
