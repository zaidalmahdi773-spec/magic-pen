// Projectiles: creation, swept collision, impact lifetime, and rendering.
class Projectile {
  constructor({ id, side, x, prevX, y, dir, speed, radius, damage }) {
    this.id = id;
    this.side = side;
    this.x = x;
    this.prevX = prevX;
    this.y = y;
    this.dir = dir;
    this.speed = speed;
    this.radius = radius;
    this.damage = damage;
    this.age = 0;
    this.state = 'flying'; // flying | impact | dead
    this.impactAge = 0;
    this.impactTarget = null; // 'fighter' | 'barrier' | null
    this.impactX = x;
  }
}

class ProjectileSystem {
  constructor() {
    this.projectiles = [];
    this.nextId = 1;
  }

  spawn(request) {
    if (!request || typeof request !== 'object') return null;
    const { side, x, prevX, y, dir, damage } = request;
    const finite = (value) => typeof value === 'number' && Number.isFinite(value);
    if (typeof side !== 'string' || side.length === 0) return null;
    if (!finite(x) || !finite(prevX) || !finite(y) || !finite(damage)) return null;
    if (dir !== 1 && dir !== -1) return null;

    const combat = CONFIG.combat;
    const projectile = new Projectile({
      id: this.nextId++,
      side,
      x,
      prevX,
      y,
      dir,
      speed: combat.projectileSpeed,
      radius: combat.projectileRadius,
      damage,
    });
    this.projectiles.push(projectile);
    return projectile;
  }

  update(dt, ctx) {
    const fighters = ctx && Array.isArray(ctx.fighters) ? ctx.fighters : [];
    const world = ctx && ctx.world ? ctx.world : null;
    const items = world && Array.isArray(world.items) ? world.items : [];
    const combat = CONFIG.combat;
    const radius = combat.projectileRadius;
    const impacts = [];

    for (const projectile of this.projectiles) {
      if (projectile.state === 'flying') {
        const firstUpdate = projectile.age === 0;
        projectile.age += dt;
        if (projectile.age >= combat.projectileMaxLife) {
          projectile.state = 'dead';
          continue;
        }

        if (!firstUpdate) projectile.prevX = projectile.x;
        const prevX = projectile.prevX;
        const newX = projectile.x + projectile.dir * projectile.speed * dt;
        const lo = Math.min(prevX, newX) - radius;
        const hi = Math.max(prevX, newX) + radius;

        let best = null;
        const consider = (left, right, target) => {
          if (hi < left || lo > right) return;
          const contactX = projectile.dir === 1 ? left - radius : right + radius;
          const score = contactX * projectile.dir;
          if (!best || score < best.score) {
            best = { score, contactX, target };
          }
        };

        for (const item of items) {
          if (!item || item.kind !== 'barrier' || !item.isActive()) continue;
          if (combat.ownProjectilesPassOwnBarriers && item.owner === projectile.side) continue;
          const bounds = item.getBounds();
          if (projectile.y < bounds.top || projectile.y > bounds.bottom) continue;
          consider(bounds.left, bounds.right, { type: 'barrier', item });
        }

        for (const fighter of fighters) {
          if (!fighter || fighter.state === 'dead') continue;
          if (fighter.side === projectile.side) continue;
          const top = fighter.y - CONFIG.stick.height - radius;
          if (projectile.y < top || projectile.y > fighter.y) continue;
          const half = CONFIG.world.fighterHalfWidth;
          consider(fighter.x - half, fighter.x + half, { type: 'fighter', fighter });
        }

        if (best) {
          projectile.x = best.contactX;
          projectile.state = 'impact';
          projectile.impactAge = 0;
          projectile.impactTarget = best.target.type;
          projectile.impactX = projectile.x;
          if (best.target.type === 'barrier') {
            let hitResult = { hit: false, broken: false };
            if (world && typeof world.hitItem === 'function') {
              hitResult = world.hitItem(best.target.item) || hitResult;
            }
            impacts.push({
              projectileId: projectile.id,
              side: projectile.side,
              target: 'barrier',
              targetId: best.target.item.id,
              x: projectile.x,
              damage: 0,
              broken: Boolean(hitResult.broken),
              absorbed: false,
            });
          } else {
            const result = best.target.fighter.takeDamage(projectile.damage, { source: 'projectile' });
            impacts.push({
              projectileId: projectile.id,
              side: projectile.side,
              target: 'fighter',
              targetId: best.target.fighter.side,
              x: projectile.x,
              damage: projectile.damage,
              broken: false,
              absorbed: Boolean(result && result.absorbed),
            });
          }
        } else {
          projectile.x = newX;
        }

        if (
          projectile.state === 'flying' &&
          (projectile.x < -radius || projectile.x > CONFIG.canvas.width + radius)
        ) {
          projectile.state = 'dead';
          continue;
        }
      } else if (projectile.state === 'impact') {
        projectile.impactAge += dt;
        if (projectile.impactAge >= combat.impactDuration) {
          projectile.state = 'dead';
        }
      }
    }

    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      if (this.projectiles[i].state === 'dead') this.projectiles.splice(i, 1);
    }
    return impacts;
  }

  render(ctx) {
    for (const projectile of this.projectiles) {
      drawProjectileArt(ctx, projectile);
    }
  }

  clear() {
    this.projectiles.length = 0;
  }

  active() {
    return this.projectiles.filter((projectile) => projectile.state === 'flying');
  }
}
