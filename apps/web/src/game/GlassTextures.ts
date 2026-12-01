import type Phaser from 'phaser';

// Authored projection from owner angle reference: 350-wide rhombus, slope 74/175.
// Canvas pixels = world pixels (zoom1); the front-bottom vertex is the contact landmark.
export const GLASS_DEPTH = 148;
export const GLASS_PADDING = 4;
export const PEDESTAL_HEIGHT = 232;
export const PEDESTAL_DECK_OFFSET = -70;
const W = 358;
const palettes = {
  messi: { edge: '#85f7ff', deep: '#075078', mid: '#119ec1', light: '#6fe8f8' },
  ronaldo: { edge: '#ff9db4', deep: '#630c32', mid: '#ca2551', light: '#ff627f' },
};

/** Two glass textures, rebuilt only on a configured brick-step change, never per frame. */
export function createGlassTextures(scene: Phaser.Scene, step: number) {
  for (const team of ['messi', 'ronaldo'] as const) {
    const p = palettes[team]; const key = `polish-glass-${team}`;
    if (scene.textures.exists(key)) scene.textures.remove(key);
    const texture = scene.textures.createCanvas(key, W, GLASS_DEPTH + step + GLASS_PADDING * 2)!;
    const c = texture.context; const f = GLASS_PADDING + GLASS_DEPTH; const h = step;
    const path = (points: number[]) => {
      c.beginPath(); c.moveTo(points[0]!, points[1]!);
      for (let i = 2; i < points.length; i += 2) c.lineTo(points[i]!, points[i + 1]!);
      c.closePath();
    };
    const left = [4, 78, 179, f, 179, f + h, 4, 78 + h];
    const right = [179, f, 354, 78, 354, 78 + h, 179, f + h];
    const top = [179, 4, 354, 78, 179, f, 4, 78];
    for (const [index, face] of [left, right, top].entries()) {
      path(face);
      const grad = c.createLinearGradient(0, index === 2 ? 0 : 78, W, f + h);
      grad.addColorStop(0, p.light); grad.addColorStop(.18, p.deep);
      grad.addColorStop(.52, p.mid); grad.addColorStop(.83, p.deep); grad.addColorStop(1, p.light);
      c.globalAlpha = index === 2 ? .80 : index === 0 ? .85 : .72;
      c.fillStyle = grad; c.fill();
      c.save(); c.clip();
      // Refraction bands, a broad specular streak and fine internal inclusions.
      c.globalAlpha = .17; c.fillStyle = p.edge;
      c.transform(1, -.42, .45, 1, 0, 0);
      c.fillRect(58, 0, 22, 330); c.fillRect(88, 0, 3, 330); c.fillRect(271, 0, 8, 330);
      c.restore();
      c.globalAlpha = .25; c.lineWidth = .8; c.strokeStyle = p.edge;
      for (let i = 0; i < 5; i++) {
        c.save(); path(face); c.clip();
        c.beginPath(); c.moveTo(28 + i * 57, 70 + i * 11);
        c.lineTo(52 + i * 57, 75 + i * 11); c.lineTo(71 + i * 57, 69 + i * 11); c.stroke(); c.restore();
      }
      // Dark separation plus luminous bevel: every slab reads as one solid piece.
      path(face); c.globalAlpha = .9; c.lineWidth = 3; c.strokeStyle = p.deep; c.stroke();
      c.globalAlpha = .95; c.lineWidth = 1.6; c.strokeStyle = p.edge;
      c.shadowColor = p.edge; c.shadowBlur = 4; c.stroke(); c.shadowBlur = 0;
    }
    path([179, 12, 336, 78, 179, 144, 22, 78]);
    const reflection = c.createLinearGradient(15, 25, 290, 140);
    reflection.addColorStop(0, '#ffffff70'); reflection.addColorStop(.4, '#ffffff00');
    reflection.addColorStop(.7, '#ffffff00'); reflection.addColorStop(1, '#ffffff38');
    c.globalAlpha = .5; c.fillStyle = reflection; c.fill();
    c.globalAlpha = .85; c.strokeStyle = '#f0fdff'; c.lineWidth = 1;
    c.beginPath(); c.moveTo(8, 77); c.lineTo(179, 5); c.lineTo(350, 77); c.stroke();
    c.globalAlpha = .5; c.lineWidth = 3; c.strokeStyle = p.edge;
    c.beginPath(); c.moveTo(179, f + 2); c.lineTo(179, f + h - 2); c.stroke();
    // Subtle inset bevel along both front lips; no cracks until a break presentation.
    c.globalAlpha = .65; c.lineWidth = 2; c.strokeStyle = p.edge;
    c.beginPath(); c.moveTo(8, 82); c.lineTo(179, f + 4); c.lineTo(350, 82); c.stroke();
    texture.refresh();
    const diagnostics = scene.game.canvas.dataset;
    diagnostics[`${team}GlassCornerAlpha`] = String(c.getImageData(0, 0, 1, 1).data[3]);
    diagnostics[`${team}GlassFaceAlpha`] = String(c.getImageData(179, 78, 1, 1).data[3]);
    if (!scene.textures.exists(`polish-pedestal-${team}`)) {
      const deck = scene.textures.createCanvas(`polish-pedestal-${team}`, 448, PEDESTAL_HEIGHT)!;
      const ctx = deck.context;
      const polygon = (points: number[], fill: string | CanvasGradient) => {
        ctx.beginPath(); ctx.moveTo(points[0]!, points[1]!);
        for (let i = 2; i < points.length; i += 2) ctx.lineTo(points[i]!, points[i + 1]!);
        ctx.closePath(); ctx.fillStyle = fill; ctx.fill(); ctx.strokeStyle = p.mid; ctx.lineWidth = 2; ctx.stroke();
      };
      const shade = ctx.createRadialGradient(224, 211, 10, 224, 211, 218);
      shade.addColorStop(0, p.mid); shade.addColorStop(1, '#00000000');
      ctx.fillStyle = shade; ctx.globalAlpha = .42; ctx.fillRect(0, 178, 448, 54); ctx.globalAlpha = 1;
      polygon([14, 88, 224, 176, 224, 208, 14, 120], '#102e43');
      polygon([224, 176, 434, 88, 434, 120, 224, 208], '#081727');
      const metal = ctx.createLinearGradient(30, 30, 400, 176);
      metal.addColorStop(0, '#255266'); metal.addColorStop(.5, '#123044'); metal.addColorStop(1, '#091420');
      polygon([224, 0, 434, 88, 224, 176, 14, 88], metal);
      ctx.strokeStyle = p.edge; ctx.shadowColor = p.mid; ctx.shadowBlur = 8; ctx.lineWidth = 2.5;
      ctx.stroke(); ctx.shadowBlur = 0;
      // Inset diamond is exactly the brick's bottom plane, with its front contact at pixel162.
      ctx.globalAlpha = .5; ctx.beginPath(); ctx.moveTo(224, 14); ctx.lineTo(399, 88);
      ctx.lineTo(224, 162); ctx.lineTo(49, 88); ctx.closePath(); ctx.stroke();
      ctx.globalAlpha = .65; ctx.beginPath(); ctx.moveTo(18, 115); ctx.lineTo(224, 201); ctx.lineTo(430, 115); ctx.stroke();
      deck.refresh();
    }
  }
  scene.game.canvas.dataset['glassTextureCount'] = String(scene.textures.getTextureKeys().filter((key) => key.startsWith('polish-glass-')).length);
}
