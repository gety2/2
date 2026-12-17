/** "?" dialog: mouse, touch and keyboard controls + texture credits. */
export class Help {
  private readonly dlg = document.getElementById('help') as HTMLDialogElement;

  constructor() {
    this.dlg.innerHTML = `
      <button class="close" type="button" aria-label="Закрити довідку">×</button>
      <h2 id="help-title">Як керувати</h2>
      <h3>Миша й трекпад</h3>
      <table>
        <tr><td>Перетягування</td><td>обертати сцену навколо вибраного тіла</td></tr>
        <tr><td>Коліщатко / жест зуму</td><td>наближати й віддаляти</td></tr>
        <tr><td>Клік на тіло чи підпис</td><td>кінематографічний переліт до нього</td></tr>
      </table>
      <h3>Дотик</h3>
      <table>
        <tr><td>Один палець</td><td>обертати</td></tr>
        <tr><td>Щипок двома пальцями</td><td>наближати й віддаляти</td></tr>
        <tr><td>Дотик до планети</td><td>перелетіти до неї; шторку з описом можна згорнути свайпом униз</td></tr>
      </table>
      <h3>Клавіші</h3>
      <table>
        <tr><td><kbd>Пробіл</kbd></td><td>пауза / продовжити</td></tr>
        <tr><td><kbd>Esc</kbd></td><td>загальний план (у повноекранному режимі перше натискання Esc виходить із повного екрана — так поводиться браузер)</td></tr>
        <tr><td><kbd>0</kbd></td><td>Сонце</td></tr>
        <tr><td><kbd>1</kbd>–<kbd>8</kbd></td><td>планети від Меркурія до Нептуна</td></tr>
        <tr><td><kbd>9</kbd></td><td>Плутон</td></tr>
        <tr><td><kbd>L</kbd> · <kbd>O</kbd></td><td>підписи · орбіти</td></tr>
        <tr><td><kbd>?</kbd></td><td>ця довідка</td></tr>
      </table>
      <h3>Масштаб і час</h3>
      <p>Положення планет і комет — справжні на поточну дату (елементи JPL). Відстані стиснуто логарифмічно, а розміри — як R<sup>0,4</sup>, тож порядок величин збережено, а все вміщається в кадр. 1× — рік за хвилину; обертання тіл і рух супутників показано сповільнено, щоб вони не мерехтіли.</p>
      <h3>Авторство текстур</h3>
      <ul>
        <li>Сонце, планети, Місяць, кільця Сатурна, хмари Землі — <a href="https://www.solarsystemscope.com/textures/" target="_blank" rel="noopener">Solar System Scope</a>, CC BY 4.0 (на основі даних NASA).</li>
        <li>Іо, Європа, Ганімед, Каллісто — NASA/JPL/USGS (Galileo, Voyager); Титан — NASA/JPL/USGS (Cassini); Тритон — NASA/JPL/USGS (Voyager 2); Плутон і Харон — NASA/JHUAPL/SwRI/USGS (New Horizons). Невкриті ділянки доповнено процедурно.</li>
        <li>Зоряне небо — NASA/Goddard SVS, Deep Star Maps 2020 (дані Gaia DR2, Hipparcos, Tycho-2: ESA).</li>
        <li>Шрифт Inter — Rasmus Andersson, SIL Open Font License.</li>
      </ul>`;
    this.dlg.querySelector('.close')!.addEventListener('click', () => this.close());
    this.dlg.addEventListener('click', (e) => {
      if (e.target === this.dlg) this.close();
    });
  }

  get open(): boolean {
    return this.dlg.open;
  }

  toggle(): void {
    if (this.dlg.open) this.close();
    else this.show();
  }

  show(): void {
    if (typeof this.dlg.showModal === 'function') this.dlg.showModal();
    else this.dlg.setAttribute('open', '');
  }

  close(): void {
    if (typeof this.dlg.close === 'function') this.dlg.close();
    else this.dlg.removeAttribute('open');
  }
}
