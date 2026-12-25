import { useEffect, useState } from 'react';
import { Smartphone, X } from 'lucide-react';

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>;
}

export default function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null);
  const [hidden, setHidden] = useState(
    () => localStorage.getItem('install-dismissed') === '1' ||
      window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true
  );

  useEffect(() => {
    const handler = (e: Event) => {
      e.preventDefault();
      setDeferred(e as BeforeInstallPromptEvent);
    };
    window.addEventListener('beforeinstallprompt', handler);
    return () => window.removeEventListener('beforeinstallprompt', handler);
  }, []);

  if (hidden) return null;

  async function install() {
    if (deferred) {
      await deferred.prompt();
      const choice = await deferred.userChoice;
      if (choice.outcome === 'accepted') {
        setHidden(true);
        return;
      }
    }
    setHidden(true);
  }

  return (
    <div className="bg-sky-50 text-sky-950 border border-sky-100 rounded-2xl p-4 flex items-start gap-3 relative">
      <button
        onClick={() => { setHidden(true); localStorage.setItem('install-dismissed', '1'); }}
        className="absolute top-3 right-3 text-sky-500"
      >
        <X size={16} />
      </button>
      <div className="w-10 h-10 rounded-xl bg-sky-500 flex items-center justify-center flex-shrink-0">
        <Smartphone size={20} className="text-white" />
      </div>
      <div className="flex-1">
        <p className="font-semibold text-sm">Установить на экран телефона</p>
        <p className="text-xs text-slate-400 mt-0.5 leading-relaxed">
          {deferred
            ? 'Добавьте иконку приложения на рабочий стол — оно откроется без адресной строки, как обычное приложение.'
            : 'На iPhone: «Поделиться» → «На экран Домой». На Android: меню браузера → «Установить приложение».'}
        </p>
        {deferred && (
          <button
            onClick={install}
            className="mt-3 bg-sky-600 text-white text-sm font-semibold rounded-xl px-4 py-2"
          >
            Установить
          </button>
        )}
      </div>
    </div>
  );
}
