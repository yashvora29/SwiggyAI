import type { CampusEvent, GroupOrder, Student } from '../../../shared/types.ts';
import { seedEvents, seedGroups } from '../data/campus.ts';
import { seedStudents } from '../data/students.ts';

export interface Tables { students: Student; events: CampusEvent; groups: GroupOrder }
export type TableName = keyof Tables;
export const TABLES: TableName[] = ['students', 'events', 'groups'];

/** Minimal persistence contract. File and MongoDB drivers both implement it. */
export interface Driver {
  kind: 'file' | 'mongodb' | 'memory';
  all<T extends TableName>(table: T): Promise<Tables[T][]>;
  get<T extends TableName>(table: T, id: string): Promise<Tables[T] | null>;
  put<T extends TableName>(table: T, doc: Tables[T]): Promise<void>;
  remove(table: TableName, id: string): Promise<void>;
}

export class Store {
  private queue: Promise<unknown> = Promise.resolve();
  readonly driver: Driver;
  constructor(driver: Driver) { this.driver = driver; }

  all<T extends TableName>(table: T) { return this.driver.all(table); }
  get<T extends TableName>(table: T, id: string) { return this.driver.get(table, id); }

  /** Writes run one at a time, so a double-click on "place order" cannot read the same cart twice. */
  write<R>(job: (driver: Driver) => Promise<R>): Promise<R> {
    const run = this.queue.then(() => job(this.driver));
    this.queue = run.catch(() => undefined);
    return run;
  }

  async seedIfEmpty(now = new Date()) {
    if ((await this.all('students')).length) return;
    await this.write(async (db) => {
      for (const s of seedStudents(now)) await db.put('students', s);
      for (const e of seedEvents(now)) await db.put('events', e);
      for (const g of seedGroups(now)) await db.put('groups', g);
    });
  }
}
