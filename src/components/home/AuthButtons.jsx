import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '@/lib/AuthContext';

// Mode local / invité : un grand bouton « Se connecter » (dégradé bleu, violet, rose, sans icône) et, dessous,
// le lien « Nouveau ici ? Créer un compte » (1.4.16).
export default function AuthButtons() {
  const { authError } = useAuth();
  const [message, setMessage] = useState('');

  const connect = () => {
    if (!navigator.onLine) { setMessage('Connexion internet requise pour votre compte.'); return; }
    window.location.href = '/login';
  };

  const register = () => {
    if (!navigator.onLine) { setMessage('Connexion internet requise pour votre compte.'); return; }
    window.location.href = '/register';
  };

  return (
    <section className="mt-8 flex flex-col items-center gap-3 max-w-sm mx-auto">
      <button
        type="button"
        onClick={connect}
        className="w-full rounded-full bg-gradient-to-r from-[#1E90FF] via-[#8A56E2] to-[#FF57B2] px-6 py-3.5 text-center text-base font-bold text-white shadow-[0_0_24px_rgba(138,86,226,0.5)] transition duration-300 hover:scale-105 active:scale-95"
      >
        Se connecter
      </button>
      <p className="text-sm text-foreground/75">
        Nouveau ici ?{' '}
        <button type="button" onClick={register} className="font-bold text-[#FF57B2] underline underline-offset-4 hover:text-[#ff7cc4]">
          Créer un compte
        </button>
      </p>
      {message && <p role="status" className="text-center text-xs text-muted-foreground">{message}</p>}
      {authError && (
        <p role="alert" className="text-center text-sm">
          Connexion requise. <Link to="/login" className="text-primary underline">Ouvrir la connexion</Link>
        </p>
      )}
    </section>
  );
}