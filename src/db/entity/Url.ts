import normalizeUrl from 'normalize-url';
import {
  Entity,
  Column,
  AfterLoad,
  ManyToMany,
  JoinTable,
  ManyToOne,
  OneToMany,
  VersionColumn,
  Relation,
  JoinColumn,
  CreateDateColumn,
  UpdateDateColumn,
  DeleteDateColumn,
} from 'typeorm';
import { v5 as uuidv5 } from 'uuid';
import isValidUrl from '../../utils/isValidUrl';
import { CrawlIssue } from './CrawlIssue';

interface UrlParts {
  hostname: string;
  pathname?: string;
  search?: string;
}

@Entity()
export class Url {
  @Column({
    type: 'char',
    length: '36',
    unique: true,
    primary: true,
    update: false,
  })
  id?: string;
  @Column()
  hostname!: string;
  @Column({ default: '/' })
  pathname?: string;
  @Column({ nullable: true, type: 'text' })
  search?: string;
  @Column({ nullable: true, type: 'timestamp' })
  crawledAt?: Date | null;

  @Column({ nullable: true, type: 'bigint' })
  duration?: number | null;

  @CreateDateColumn({ type: 'timestamp' })
  public createdAt?: Date;

  @UpdateDateColumn({ type: 'timestamp' })
  public updatedAt?: Date;

  @DeleteDateColumn({ type: 'timestamp' })
  public deletedAt?: Date;

  @VersionColumn()
  version?: number;

  @ManyToOne(() => Url, { nullable: true, onDelete: 'SET NULL' })
  @JoinColumn()
  canonical?: Relation<Url> | null;

  // all the urls on this page
  @ManyToMany(() => Url, { nullable: true, cascade: true })
  @JoinTable({
    name: 'url_urls',
  })
  urls?: Promise<Relation<Url[]>>;

  @OneToMany(() => CrawlIssue, (issue: CrawlIssue) => issue.url)
  issues?: Relation<CrawlIssue>;

  // computed full url property
  @Column({ select: false, readonly: true, insert: false, nullable: true })
  url!: string;

  @AfterLoad()
  computed(): string {
    const { hostname, pathname, search } = this;
    this.url = Url.getUrl({ hostname, pathname, search });
    return this.url;
  }

  constructor(
    { hostname, pathname, search, ...params }: UrlParts & Partial<Url> = {
      hostname: '',
    },
  ) {
    Object.assign(this, { hostname, pathname, search, ...params });
    this.id = Url.generateId({ hostname, pathname, search });
  }

  public static getUrl({ hostname, pathname, search }: UrlParts): string {
    const url = `https://${hostname}${pathname ?? ''}${search ?? ''}`;
    if (isValidUrl(url)) {
      return normalizeUrl(url);
    } else {
      return url;
    }
  }

  public static normaliseUrl(url: string) {
    return normalizeUrl(url, {
      forceHttps: true,
      stripHash: true,
      removeQueryParameters: [
        'reviewPageNumber',
        'adobe_mc',
        'adId',
        'utm_medium',
        'utm_source',
        'utm_campaign',
        'pid',
        'icmpid',
        'citrusAdId',
        'bvstate',
        '_gl',
        'fbclid',
      ],
    });
  }

  public static urlToParts(url: string): UrlParts {
    const { hostname, pathname, search } = new URL(Url.normaliseUrl(url));
    return { hostname, pathname, search };
  }

  public static generateId(urlParts: UrlParts): string {
    return uuidv5(Url.getUrl(urlParts), uuidv5.URL);
  }
}
