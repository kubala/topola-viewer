import Lightbox from 'yet-another-react-lightbox';
import Captions from 'yet-another-react-lightbox/plugins/captions';
import 'yet-another-react-lightbox/plugins/captions.css';
import Counter from 'yet-another-react-lightbox/plugins/counter';
import 'yet-another-react-lightbox/plugins/counter.css';
import Thumbnails from 'yet-another-react-lightbox/plugins/thumbnails';
import 'yet-another-react-lightbox/plugins/thumbnails.css';
import Zoom from 'yet-another-react-lightbox/plugins/zoom';
import 'yet-another-react-lightbox/styles.css';
import {Image} from './image-gallery';

interface Props {
  images: Image[];
  index: number;
  onClose: () => void;
}

/** Full-screen image viewer with next/previous, zoom and thumbnails. */
export default function ImageLightbox(props: Props) {
  return (
    <Lightbox
      open
      close={props.onClose}
      index={props.index}
      slides={props.images.map((image) => ({
        src: image.url,
        alt: image.title || image.filename,
        title: image.title,
        description: image.filename,
      }))}
      plugins={[Captions, Counter, Thumbnails, Zoom]}
      carousel={{finite: true}}
      zoom={{maxZoomPixelRatio: 4, scrollToZoom: true}}
      captions={{descriptionTextAlign: 'center'}}
    />
  );
}
