import { moduleMetadata, type Meta, type StoryObj } from '@storybook/angular-vite';
import { expect, fireEvent, userEvent, within } from 'storybook/test';
import { TranslatePipe } from '../translate.pipe';
import { mobile } from '../../testing/storybook/providers';
import { LanguageSelector } from './language-selector';

const meta = {
  title: 'Shared/Language selector',
  component: LanguageSelector,
  parameters: {
    docs: {
      description: {
        component:
          'The real translated Material selector. Bundled English/Spanish catalogs update labels immediately. Story storage is in-memory and cannot change saved application preferences.',
      },
    },
  },
  decorators: [moduleMetadata({ imports: [TranslatePipe] })],
  render: () => ({
    template: `
      <h1>{{ 'settings.title' | translate }}</h1>
      <app-language-selector />
    `,
  }),
} satisfies Meta<LanguageSelector>;
export default meta;
type Story = StoryObj<LanguageSelector>;

export const Default: Story = {};
export const ChangesLanguage: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const page = within(canvasElement.ownerDocument.body);
    const select = canvas.getByRole('combobox', { name: 'Language' });
    await userEvent.click(select);
    await userEvent.click(await page.findByRole('option', { name: 'Español' }));
    await expect(canvas.getByRole('heading')).toHaveTextContent('Ajustes de la aplicación');
    await expect(canvas.getByRole('combobox', { name: 'Idioma' })).toHaveTextContent('Español');
    await expect(canvasElement.ownerDocument.documentElement).toHaveAttribute('lang', 'es');
  },
};
export const Keyboard: Story = {
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const select = canvas.getByRole('combobox', { name: 'Language' });
    await userEvent.tab();
    await expect(select).toHaveFocus();
    // CDK's key manager also reads legacy keyCode on synthetic keyboard events.
    fireEvent.keyDown(select, { key: 'Enter', code: 'Enter', keyCode: 13 });
    await within(canvasElement.ownerDocument.body).findByRole('option', { name: 'Español' });
    fireEvent.keyDown(select, { key: 'End', code: 'End', keyCode: 35 });
    fireEvent.keyDown(select, { key: 'Enter', code: 'Enter', keyCode: 13 });
    await expect(await canvas.findByRole('combobox', { name: 'Idioma' })).toHaveFocus();
    await expect(canvas.getByRole('heading')).toHaveTextContent('Ajustes de la aplicación');
  },
};
export const Mobile: Story = { globals: mobile };
