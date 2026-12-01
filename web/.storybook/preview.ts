import {
  applicationConfig,
  componentWrapperDecorator,
  type Preview,
} from '@storybook/angular-vite';
import { storyProviders } from '../src/app/testing/storybook/providers';
import '../src/styles.scss';
import './preview.css';

const preview: Preview = {
  decorators: [
    applicationConfig({ providers: storyProviders() }),
    componentWrapperDecorator((story) => `<main class="story-stage">${story}</main>`),
  ],
  tags: ['autodocs'],
  parameters: {
    layout: 'fullscreen',
    controls: { expanded: true },
    viewport: {
      options: {
        desktop: { name: 'Desktop', styles: { width: '1280px', height: '900px' }, type: 'desktop' },
        mobile: { name: 'Mobile', styles: { width: '390px', height: '844px' }, type: 'mobile' },
      },
    },
    a11y: {
      test: 'error',
      options: { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'] },
    },
  },
  initialGlobals: {
    viewport: { value: 'desktop', isRotated: false },
  },
};

export default preview;
