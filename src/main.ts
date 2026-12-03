import './style.css';
import { Game } from './core/Game';

const gameContainer = document.querySelector<HTMLElement>('#game');
const hudContainer = document.querySelector<HTMLElement>('#hud');
const loading = document.querySelector<HTMLElement>('#loading');

async function boot(): Promise<void> {
  if (!gameContainer || !hudContainer) {
    throw new Error('Missing #game or #hud container in the document.');
  }

  const game = await Game.create(gameContainer, hudContainer);
  game.start();

  loading?.classList.add('fade-out');
  window.setTimeout(() => loading?.remove(), 500);
}

boot().catch((error: unknown) => {
  console.error(error);
  if (loading) {
    loading.textContent = `Failed to load: ${error instanceof Error ? error.message : String(error)}`;
  }
});
