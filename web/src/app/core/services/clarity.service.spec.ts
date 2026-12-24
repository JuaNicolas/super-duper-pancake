import Clarity from '@microsoft/clarity';
import { ClarityService } from './clarity.service';

describe('ClarityService', () => {
  let service: ClarityService;
  let anchor: HTMLScriptElement;

  beforeEach(() => {
    service = new ClarityService();
    anchor = document.createElement('script');
    document.head.appendChild(anchor);
  });

  afterEach(() => {
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
    document.getElementById('clarity-script')?.remove();
    anchor.remove();
    Reflect.deleteProperty(window, 'clarity');
  });

  it('initializes the SDK once and rejects a different project', () => {
    const init = vi.spyOn(Clarity, 'init');

    expect(service.init(' project123 ')).toBe(true);
    expect(service.init('project123')).toBe(true);
    expect(init).toHaveBeenCalledOnce();
    expect(init).toHaveBeenCalledWith('project123');
    expect(document.getElementById('clarity-script')?.getAttribute('src')).toBe(
      'https://www.clarity.ms/tag/project123?ref=npm',
    );
    expect(() => service.init('other')).toThrow('another project ID');
  });

  it('forwards the supported APIs and requires explicit consent values', () => {
    service.init('project123');
    const clarity = vi.fn();
    Reflect.set(window, 'clarity', clarity);

    service.setTag('key', ['one', 'two']);
    service.identify('user', 'session', 'page', 'name');
    service.event('played');
    service.consent(false);
    service.consentV2({ ad_Storage: 'denied', analytics_Storage: 'granted' });
    service.upgrade('reason');

    expect(clarity.mock.calls).toEqual([
      ['set', 'key', ['one', 'two']],
      ['identify', 'user', 'session', 'page', 'name'],
      ['event', 'played'],
      ['consent', false],
      ['consentv2', { ad_Storage: 'denied', analytics_Storage: 'granted' }],
      ['upgrade', 'reason'],
    ]);
  });

  it('reports invalid initialization and calls before initialization', () => {
    expect(() => service.init('  ')).toThrow('project ID is required');
    expect(() => service.event('played')).toThrow('Initialize Clarity');
    vi.spyOn(Clarity, 'init').mockImplementation(() => {});
    expect(() => service.init('project123')).toThrow('could not be initialized');
    expect(() => service.event('played')).toThrow('Initialize Clarity');
  });

  it('does not silently reuse a script for another project', () => {
    service.init('project123');
    const anotherInstance = new ClarityService();

    expect(() => anotherInstance.init('other')).toThrow('another project ID');
    expect(anotherInstance.init('project123')).toBe(true);
  });

  it('does not access the SDK outside the browser', () => {
    const init = vi.spyOn(Clarity, 'init');
    const event = vi.spyOn(Clarity, 'event');
    vi.stubGlobal('window', undefined);

    expect(service.init('project123')).toBe(false);
    expect(() => service.event('played')).not.toThrow();
    expect(init).not.toHaveBeenCalled();
    expect(event).not.toHaveBeenCalled();
  });
});
