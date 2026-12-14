/*

 Unitrad UI 検索結果

 Copyright (c) 2018 CALIL Inc.
 This software is released under the MIT License.
 http://opensource.org/licenses/mit-license.php

 */

import React from 'react';
import ReactPaginateModule from 'react-paginate';

/*
 react-paginateはCommonJSで module.exports = {__esModule: true, default: Component}
 を返す。esbuildは __toESM(..., 1) でラップし、__esModule を見ずにmodule.exports全体を
 defaultへ入れるため、そのまま使うとコンポーネントではなくオブジェクトが渡り
 「Element type is invalid ... got: object」になる。browserifyはrequireをそのまま
 扱っていたので起きなかった。
 */
const ReactPaginate: any = (ReactPaginateModule as any)?.default ?? ReactPaginateModule;
import {
  api,
  normalizeQuery,
  isEqualQuery,
  isEmptyQuery,
} from '../api'
import {processExcludes, applyIncludes, applySort, filterRemains} from '../sort'
import Book from './book';


type State = {
  result: UnitradResult | null | undefined,
  selected_id: string | null | undefined,
  sort_column: string,
  sort_order: '' | 'descend' | 'ascend',
  sort_class: Array<string>,
  page: number,
  established_query?: UnitradQuery,
  region: string,
};

type Props = {
  filter: number,
  filters: Array<UIFilter>,
  excludes: Array<number>,
  selected_id?: string | null,
  query: UnitradQuery,
  region: string,
  includes: Array<number>,
  mapping: { [key: string]: UnitradMapping },
  lazyHidden?: Array<string> | null,
  externalLinks: Array<UIExternal>,
  holdingLinkReplacer?: Function | null,
  holdingOrder?: Array<number> | null,
  rows: number,
  customHoldingView: React.ComponentType<any>,
  customDetailView?: React.ComponentType<any> | null,
  customNotFoundView?: React.ComponentType<any> | null,
  changeFilter: Function,
  hideSide: boolean,
  showLogo: boolean,
  filterMessage?: string | null,
  filterTitle?: string | null,
  is_multiple_region: boolean,
  showFooter?: boolean,
  linkLogo?: boolean,
  coverImage?: React.ComponentType<any>
};


export default class Results extends React.Component<Props, State> {
  _query: UnitradQuery | undefined;
  api: api | undefined;
  started: number | undefined;
  ariaTime: number | null | undefined;

  constructor(props: Props) {
    super(props);
    this.state = {
      page: 0,
      result: null,
      selected_id: this.props.selected_id,
      sort_column: '',
      sort_order: '',
      sort_class: [],
      region: ''
    };
  }

  doUpdate(data: UnitradResult) {
    processExcludes(data.books, this.props.excludes); // 除外データを削除する
    this.setState({'result': data, 'region': this.props.region});
  }

  componentDidMount() {
    if (!isEqualQuery(this._query, this.props.query) || (this._query && this._query.region !== this.props.region)) {
      if (this.api) this.api.kill();
      this._query = normalizeQuery(this.props.query);
      this._query.region = this.props.region;
      this.started = Date.now();
      if (!isEmptyQuery(this._query)) {
        this.api = new api(this._query, this.doUpdate.bind(this));
      } else {
        setTimeout(() => {
          if (isEmptyQuery(this._query)) {
            this.setState({result: null});
          }
        }, 600)
      }
      setTimeout(() => {
        this.setState({}); // 時間がかかっていますの更新
      }, 5500)
    }
  }

  componentDidUpdate() {
    this.componentDidMount();
  }

  componentWillUnmount() {
    if (this.api) this.api.kill();
  }

  onSelectBook(e: React.SyntheticEvent) {
    if (window.getSelection()!.toString() !== '') return; // 選択中はクリックを処理しない
    let current: Element | null | undefined = e.target as Element;
    while (current && current.parentNode) {
      const dataId = current.attributes.getNamedItem('data-id');
      if (dataId) {
        let hash = dataId.value;
        if (typeof history.pushState === 'function' && history.state !== undefined) {
          history.pushState('selected_id', '', location.pathname + location.search + '#' + hash);
        }
        this.setState({'selected_id': hash});
        break
      }
      current = current.parentElement;
    }
  }

  // #(hash)を消す
  removeHash() {
    if (location.hash !== '') {
      if (typeof history.pushState === 'function' && history.state !== undefined) {
        history.replaceState('search', '', location.pathname + location.search);
      } else {
        location.hash = '';
      }
    }
    (this.state as any).selected_id = null;
  }

  onClose() {
    this.removeHash();
    this.setState({'selected_id': null});
  }

  handlePageClick(data: { selected: number }) {
    this.removeHash();
    this.setState({page: data.selected, selected_id: null});
  }

  onSort(e: React.SyntheticEvent) {
    this.removeHash();
    let target: null | Element & HTMLElement = e.target as Element & HTMLElement;
    while (target && !target.className.match('sort')) {
      target = target.parentElement;
    }
    let names = ['triangle'];
    let column = target && target.dataset ? target.dataset.sortColumn : null;
    if (typeof column !== 'string') return;
    const firstOrders: { [key: string]: 'ascend' | 'descend' } = {
      title: 'ascend',
      author: 'ascend',
      publisher: 'ascend',
      pubdate: 'descend',
      isbn: 'ascend',
      holdings: 'descend'
    };
    let nextOrder: '' | 'ascend' | 'descend';
    let currentOrder: string = (this.state.sort_column === column) ? this.state.sort_order : '';
    if (currentOrder === '') {
      nextOrder = firstOrders[column];
      names.push(nextOrder);
    } else if (currentOrder === firstOrders[column]) {
      nextOrder = firstOrders[column] === 'ascend' ? 'descend' : 'ascend';
      names.push(nextOrder);
      names.push('rotate');
    } else {
      nextOrder = '';
      names.push(currentOrder + '-fadeout');
    }
    this.setState({page: 0, sort_column: column, sort_order: nextOrder, sort_class: names});
  }

  onSortKeyUp(e: React.KeyboardEvent) {
    e = e || (window.event as any);
    if (e.keyCode === 13) {
      e.stopPropagation();
      this.onSort(e);
    }
  }

  filterRemains(remains: Array<string>) {
    return filterRemains(remains, this.props.includes, this.props.mapping[this.props.region].name_to_id)
  }

  render() {
    let _books: Array<UnitradBook> = [];
    let message: string = '';
    let notfound = false;
    let complete = false;
    if (this.state.result && this.state.result.books) {
      _books = applyIncludes(this.state.result.books, this.props.includes);
      if (this.state.sort_order !== '') {
        _books = applySort(_books, this.state.sort_column, this.state.sort_order === 'descend', this.props.includes);
      }
    }

    // メッセージの作成

    if (this.state.result && this.state.result.books) {
      let _remains: Array<string> = this.filterRemains(this.state.result.remains);

      if (this.state.result && this.state.result.running && _books.length > 10 && this.props.lazyHidden) {
        for (let name of this.props.lazyHidden) {
          if (_remains.indexOf(name) !== -1) {
            _remains.splice(_remains.indexOf(name), 1);
          }
        }
      }

      if (this.state.result) {
        if (this.state.result.running && _remains.length > 0) {
          if (this.started && Date.now() - this.started < 1500 && _books.length === 0) {
            message = 'さがしています。';
          } else {
            message = String(_books.length) + "件見つかりました。";
            if (_remains.length < 5 && (this.started && Date.now() - this.started > 5000)) {
              message += _remains.join(',') + "は時間がかかっています。";
            } else {
              message += "あと " + _remains.length + "館。"
            }
          }
        } else {
          complete = true;
          if (_books.length > 0) {
            message = String(_books.length) + "件見つかりました。";
          } else if (!isEmptyQuery(this.props.query)) {
            message = "見つかりませんでした。";
            if (this.state.result && this.state.result.books && this.state.result.books.length === 0) {
              notfound = true;
            } else {
              message += "「" + (this.props.filterTitle ? this.props.filterTitle : "地域で絞り込み") + "」を変更してみましょう。"
            }
          }
          let _errors = this.filterRemains(this.state.result.errors);
          if (_errors.length > 0) {
            message += _errors.join(',') + "は検索できませんでした。";
          }
          this.ariaTime = null;
        }
      }

    } else {
      if (isEmptyQuery(this.props.query)) {
        message = "";
      } else {
        message = "さがしています。";
      }
    }
    let messageAria = '';
    if (this.ariaTime && Date.now() - this.ariaTime < 5000) {
    } else {
      this.ariaTime = Date.now();
      messageAria = message;
      message = '';
    }

    let headers = [
      {label: 'タイトル', id: 'title',},
      {label: '著者名', id: 'author'},
      {label: '出版者', id: 'publisher'},
      {label: '出版年', id: 'pubdate'},
      {label: 'ISBN', id: 'isbn'},
      {label: '所蔵館', id: 'holdings'}
    ];
    let classNames = ['results', `region-${this.props.region}`, `filter-${this.props.filter}`];
    if (_books.length === 0 || isEmptyQuery(this.props.query)) {
      classNames.push('empty');
    }

    return (
      <div
        className={'emcontainer' + ((this.props.hideSide === true) ? ' onecolumn' : '') + ((this.props.showFooter === true) ? ' showfooter' : '') + (isEmptyQuery(this.props.query) ? ' emptyall' : '')}>
        <div className="emresults">
          <div className={'message ' + (isEmptyQuery(this.props.query) ? 'empty' : '')}>
            <span role="log" aria-live="polite" aria-atomic="true">{messageAria}</span>
            {message}
            {(() => {
              if (this.props.filterMessage) return this.props.filterMessage
            })()}
            {(() => {
              if (notfound && this.props.customNotFoundView) {
                return (
                  <this.props.customNotFoundView externalLinks={this.props.externalLinks} query={this.props.query}/>
                )
              } else if (notfound && this.props.externalLinks.length > 0) {
                return (
                  <div className="notFound">
                    {this.props.externalLinks.map((f) => {
                      return (<div><a href={f.url(this.props.query)} target="_blank">{f.description}</a></div>);
                    })}
                  </div>
                )
              }
            })()}
          </div>
          <div
            className={classNames.join(' ')}
            aria-busy={this.state.result ? this.state.result.running : undefined}
            aria-rowcount={_books.length}
            aria-readonly="true"
            role="grid">
            <div className="row header" role="row">
              {headers.map((header) => {
                let label = '';
                let cls = '';
                if (this.state.sort_column === header.id) {
                  cls = this.state.sort_class.join(' ');
                  if (this.state.sort_order) {
                    label = (this.state.sort_order === 'ascend') ? '昇順に並び替えました' : '降順に並び替えました';
                    if (this.state.sort_column === 'pubdate') {
                      label = (this.state.sort_order === 'ascend') ? '古い順に並び替えました' : '新しい順に並び替えました';
                    }
                  }
                }
                return (
                  <a key={header.id}
                     role="columnheader"
                     className={header.id + ' sort'}
                     data-sort-column={header.id}
                     tabIndex={0}
                     aria-sort={((this.state.sort_column === header.id && this.state.sort_order !== '') ? this.state.sort_order + 'ing' : 'none') as any}
                     onKeyUp={this.onSortKeyUp.bind(this)}
                     onClick={this.onSort.bind(this)}>
                    {header.label}
                    <span className={cls} aria-live="assertive" aria-label={label}/>
                  </a>
                )
              })}
            </div>
            {_books.slice(this.state.page * this.props.rows, this.state.page * this.props.rows + this.props.rows).map((book, idx) => {
              return (
                <Book key={this.props.region + "-" + book.id}
                      book={book}
                      uuid={this.state.result ? this.state.result.uuid : ''}
                      index={idx + this.state.page * this.props.rows + 1}
                      opened={this.state.selected_id === book.id}
                      region={this.state.region ? this.state.region : this.props.region}
                      libraries={this.props.mapping[this.state.region].libraries}
                      name_to_id={this.props.mapping[this.state.region].name_to_id}
                      excludes={this.props.excludes}
                      includes={this.props.includes}
                      holdingLinkReplacer={this.props.holdingLinkReplacer}
                      holdingOrder={this.props.holdingOrder}
                      customHoldingView={this.props.customHoldingView}
                      customDetailView={this.props.customDetailView}
                      coverImage={this.props.coverImage}
                      isbnAdvanced={this.state.sort_column === 'isbn' && this.state.sort_order !== ''}
                      remains={this.state.result ? this.state.result.remains : []}
                      onClose={this.onClose.bind(this)}
                      onSelect={this.onSelectBook.bind(this)}
                />
              );
            })}
            {(() => {
              if (Math.ceil(_books.length / this.props.rows) > 1) {
                return (
                  <ReactPaginate previousLabel="前のページ"
                                 nextLabel="次のページ"
                                 pageClassName="page"
                                 breakLabel="..."
                                 pageCount={Math.ceil(_books.length / this.props.rows)}
                                 marginPagesDisplayed={2}
                                 forcePage={this.state.page}
                                 pageRangeDisplayed={5}
                                 onPageChange={this.handlePageClick.bind(this)}
                                 containerClassName={"pagination"}
                                 activeClassName={"active"}/>
                );
              }
            })()}
            {(() => {
              if (this.props.hideSide === true && this.props.externalLinks.length > 0) {
                return (
                  <div className={complete ? 'externals show' : 'externals hide'}>
                    <span>外部サイトでさらに検索</span>
                    <div>
                      {this.props.externalLinks.map((f, idx) => {
                        return (
                          <a href={f.url(this.props.query)}
                             key={'ext_' + idx}
                             target="_blank"
                             title={f.description}>{f.label}</a>);
                      })}
                    </div>
                  </div>
                )
              }
            })()}
          </div>
        </div>
        {(() => {
          if (this.props.hideSide === false) {
            return (
              <div
                className={'emside ' + ((isEmptyQuery(this.props.query) || (this.state.result && this.state.result.books.length === 0 && this.props.filter === 0 && !this.props.is_multiple_region)) ? 'empty' : 'show')}>
                <div className="block" style={{display: isEmptyQuery(this.props.query) ? 'none' : 'block'}}>
                  <p id="regionslabel"
                     className="filter">{this.props.filterTitle ? this.props.filterTitle : "地域で絞り込み"}</p>
                  <div className="items" role="radiogroup" aria-labelledby="regionslabel">
                    {this.props.filters.map((f) => {
                      return (
                        <button
                          role="radio"
                          aria-checked={(this.props.filter === f.id || (!this.props.filter && f.id === 0))}
                          className={(this.props.filter === f.id || (!this.props.filter && f.id === 0)) ? 'active' : ''}
                          onClick={this.props.changeFilter.bind(this)}
                          data-id={f.id}
                          key={f.id}>{f.name}</button>
                      );
                    })}
                  </div>
                </div>
                {(() => {
                  if (this.props.externalLinks.length > 0) {
                    return (
                      <div className="block" style={{display: isEmptyQuery(this.props.query) ? 'none' : 'block'}}>
                        <p>外部サイト</p>
                        <div className="items" role="radiogroup">
                          {this.props.externalLinks.map((f, idx) => {
                            return (
                              <a href={f.url(this.props.query)}
                                 key={'ext_' + idx}
                                 target="_blank"
                                 className="external"
                                 title={f.description}>{f.label}</a>);
                          })}
                        </div>
                      </div>
                    )
                  }
                })()}
                {(() => {
                  if (this.props.showLogo) {
                    if (this.props.linkLogo && isEmptyQuery(this.state.established_query)) {
                      return (
                        <div className="sidelogo">
                          <a href="https://calil.jp/" target="_blank" tabIndex={-1}
                             aria-label="カーリルのウェブサイトにリンク">
                            <span className="poweredby"/>
                          </a>
                        </div>
                      )
                    } else {
                      return <div className="sidelogo"><span className="poweredby" role="img" aria-label="このサービスの検索技術はカーリルが提供しています"/></div>
                    }
                  }
                })()}
              </div>
            )
          }
        })()}
      </div>
    );
  }
}
