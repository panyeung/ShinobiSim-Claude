import { describe, expect, it } from 'vitest';
import { Sim } from '../../src/engine/sim';
import { gearPrice } from '../../src/engine/systems/gear';
import { priced, priceIndex } from '../../src/engine/systems/prices';
import { content, newWorld } from './helpers';

describe('浮动物价', () => {
  it('缺了涨价，多了降价，打仗再涨', () => {
    const world = newWorld('prices');
    const sim = new Sim(world, content);
    const town = world.settlements[0];
    town.stock.materials = 20;
    expect(priceIndex(sim, town, 'materials')).toBe(100);
    town.stock.materials = 1;
    expect(priceIndex(sim, town, 'materials')).toBe(200);
    town.stock.materials = 100;
    expect(priceIndex(sim, town, 'materials')).toBe(75);
    town.stock.food = 0;
    expect(priceIndex(sim, town, 'food')).toBe(200);
    const nation = sim.nationOf(town.id)!;
    world.wars.push({ id: 'w1', aggressor: nation.id, defender: 'x' } as never);
    expect(priceIndex(sim, town, 'materials')).toBe(125);
  });

  it('有价的东西最少一钱，铺子价随当地行情', () => {
    const world = newWorld('prices');
    const sim = new Sim(world, content);
    const person = world.people.find((item) => item.died === null && sim.mainSettlement(item.loc) !== undefined)!;
    const town = sim.mainSettlement(person.loc)!;
    town.stock.materials = 100;
    expect(priced(sim, town, 'materials', 1)).toBe(1);
    const cheap = gearPrice(sim, person, 'blade');
    town.stock.materials = 0;
    expect(gearPrice(sim, person, 'blade')).toBeGreaterThan(cheap);
  });
});
