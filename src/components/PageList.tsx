import type { ReactNode, Ref } from 'react'
import { createChange, createReorder, definePrimitive, type ReorderDraft } from '@ui-sdk/core'
import { createParts } from '@ui-sdk/react/primitive'
import { GripVertical } from 'lucide-react'
import { Thumbnail } from '../SlideView'
import type { Slide } from '../model'

type Order = { value: string[]; onValueChange: (order: string[]) => void }

const pageList = definePrimitive({
  name: 'page-list',
  options: { value: 'list', onValueChange: 'callback' },
  state: ({ value }: Order) => ({ value, draft: null as ReorderDraft | null }),
  sync: ({ value }) => ({ value }),
  api(context) {
    const change = createChange(context)
    return createReorder(context, {
      slot: 'item',
      key: 'value',
      draft: 'draft',
      preview: true,
      orientation: () =>
        getComputedStyle(context.element('root')!).flexDirection === 'row' ? 'horizontal' : 'vertical',
      disabled: () => context.store.get().value.length < 2,
      label: (key) => context.element('item', key)?.getAttribute('aria-label') ?? 'Page',
      set: (order, details) => change('value', order, details),
    })
  },
  slots: (slot) => ({
    root: slot<object, { order: string[] }>({
      state: (state, { api }) => ({ order: api.order(state) }),
    }),
    item: slot<{ value: string }>({
      props: { value: 'string' },
      bind: (el, part) => part.api.bind(el, part),
      attrs: (state, { api, key }) => ({
        'data-moving': api.moving(state, key) ? '' : undefined,
        'data-dragging': api.dragging(state, key) ? '' : undefined,
      }),
      on: {
        pointerdown: (event, { api, key }) => {
          // The rest of the thumbnail stays swipeable on touch screens.
          if (event.pointerType === 'touch' && !(event.target as Element).closest('.page-number')) return
          api.pointerdown(event, key)
        },
        keydown: (event, { api, key, store }) => {
          if (!store.get().draft && event.key === 'Enter') return
          if (api.keydown(event, key)) event.stopPropagation()
        },
      },
    }),
  }),
})

const { Root, Item } = createParts(pageList, { root: 'div', item: 'button' })

type Props = {
  pages: Slide[]
  current: Slide
  activeRef: Ref<HTMLDivElement>
  onSelect: (index: number) => void
  onReorder: (pages: Slide[]) => void
  children: ReactNode
}

export function PageList({ pages, current, activeRef, onSelect, onReorder, children }: Props) {
  const byId = new Map(pages.map((page) => [page.id, page]))
  return (
    <Root
      className="thumbnails"
      role="group"
      aria-label="Pages"
      value={[...byId.keys()]}
      onValueChange={(order) => onReorder(order.map((id) => byId.get(id)!))}
    >
      {({ order }) =>
        order.map((id, index) => {
          const page = byId.get(id)!
          const active = page.id === current.id
          return (
            <div className={active ? 'thumb active' : 'thumb'} key={id} ref={active ? activeRef : null}>
              <Item
                value={id}
                type="button"
                className="preview"
                aria-label={('Page ' + (index + 1) + ' ' + page.title).trim()}
                aria-current={active ? 'page' : undefined}
                aria-keyshortcuts={pages.length > 1 ? 'Space' : undefined}
                title={pages.length > 1 ? 'Drag to reorder or press Space and use the arrow keys' : undefined}
                onClick={() => onSelect(pages.indexOf(page))}
              >
                <span className="page-number">
                  {index + 1}
                  {pages.length > 1 && <GripVertical />}
                </span>
                <Thumbnail slide={page} index={index} total={order.length} />
              </Item>
              {active && children}
            </div>
          )
        })
      }
    </Root>
  )
}
