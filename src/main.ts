import './style.css';
import { GameApp } from './game/gameApp';

const appRoot = document.querySelector<HTMLDivElement>('#app');
if (appRoot) {
  new GameApp(appRoot);
}
