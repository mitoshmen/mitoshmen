// Игровой стол: кто сидит, идёт ли партия. Правила конкретной игры приходят модулем.
const BOTS = ['Бот Арман', 'Бот Дана', 'Бот Нұрлан'];

export class Table {
  seats = [];   // { id, name, bot }
  state = null; // состояние партии или null, пока ждём игроков

  constructor(game) {
    this.game = game;
  }

  seatOf(id) {
    return this.seats.findIndex((s) => s.id === id);
  }

  get playing() {
    return !!this.state && this.state.winner === null;
  }

  join(id, name) {
    if (this.playing || this.seats.length >= this.game.max || this.seatOf(id) >= 0) return false;
    this.state = null;
    this.seats.push({ id, name, bot: false });
    return true;
  }

  addBot(by) {
    if (this.playing || this.seatOf(by) < 0 || this.seats.length >= this.game.max) return false;
    this.state = null;
    const n = this.seats.filter((s) => s.bot).length;
    this.seats.push({ id: -1 - n, name: BOTS[n], bot: true });
    return true;
  }

  start(by) {
    if (this.playing || this.seatOf(by) < 0 || this.seats.length < this.game.min) return false;
    this.state = this.game.init(this.seats.length);
    return true;
  }

  // вместо ушедшего во время партии играет бот; без людей стол освобождается
  leave(id) {
    const seat = this.seatOf(id);
    if (seat < 0) return false;
    if (this.playing) this.seats[seat] = { id: -10 - seat, name: `Бот вместо ${this.seats[seat].name}`, bot: true };
    else {
      this.seats.splice(seat, 1);
      this.state = null;
    }
    if (!this.seats.some((s) => !s.bot)) {
      this.seats = [];
      this.state = null;
    }
    return true;
  }

  act(id, action) {
    const seat = this.seatOf(id);
    if (seat < 0 || !this.playing || !action || typeof action !== 'object') return false;
    return this.game.act(this.state, seat, action);
  }

  get botToMove() {
    return this.playing && this.seats[this.state.turn]?.bot === true;
  }

  botMove() {
    return this.botToMove && this.game.act(this.state, this.state.turn, this.game.bot(this.state, this.state.turn));
  }

  view(id) {
    const seat = this.seatOf(id);
    return {
      seats: this.seats.map((s) => ({ name: s.name, bot: s.bot })),
      seat,
      min: this.game.min,
      max: this.game.max,
      state: this.state && this.game.view(this.state, seat),
    };
  }
}
