import type { CSSProperties, HTMLAttributes } from 'react'
import { createContext, useContext } from 'react'

import { mergeProps } from '@base-ui/react/merge-props'
import { useRender } from '@base-ui/react/use-render'
import { cn } from 'cn'
import { MinusIcon, PlusIcon, ChevronDownIcon } from 'lucide-react'

import type { ItemInstance } from '@headless-tree/core'

type ToggleIconType = 'chevron' | 'plus-minus'

/** What Tree and TreeDragLine read of the instance `useTree` returns. */
interface TreeInstanceParts {
	getContainerProps?: () => HTMLAttributes<HTMLDivElement>
	getDragLineStyle?: () => CSSProperties
}

interface TreeContextValue {
	indent: number
	/** What TreeItemLabel reads of the item it sits in, whatever its data. */
	currentItem?: Pick<ItemInstance<unknown>, 'isFolder' | 'isExpanded' | 'getItemName'>
	tree?: TreeInstanceParts
	toggleIconType?: ToggleIconType
}

const TreeContext = createContext<TreeContextValue>({
	indent: 20,
	currentItem: undefined,
	tree: undefined,
	toggleIconType: 'plus-minus',
})

function useTreeContext() {
	return useContext(TreeContext)
}

interface TreeProps extends HTMLAttributes<HTMLDivElement> {
	indent?: number
	tree?: TreeInstanceParts
	toggleIconType?: ToggleIconType
}

function Tree({ indent = 20, tree, className, toggleIconType = 'chevron', ...props }: TreeProps) {
	const containerProps =
		tree && typeof tree.getContainerProps === 'function' ? tree.getContainerProps() : {}
	const mergedProps = { ...props, ...containerProps }

	// Extract style from mergedProps to merge with our custom styles
	const { style: propStyle, ...otherProps } = mergedProps

	// Merge styles
	const mergedStyle = {
		...propStyle,
		'--tree-indent': `${indent}px`,
	} as CSSProperties

	return (
		<TreeContext.Provider value={{ indent, tree, toggleIconType }}>
			<div
				data-slot="tree"
				style={mergedStyle}
				className={cn('flex flex-col', className)}
				{...otherProps}
			/>
		</TreeContext.Provider>
	)
}

interface TreeItemProps<T> extends Omit<useRender.ComponentProps<'button'>, 'indent'> {
	item: ItemInstance<T>
	indent?: number
}

function TreeItem<T>({ item, className, render, children, ...props }: TreeItemProps<T>) {
	const parentContext = useTreeContext()
	const { indent } = parentContext

	const itemProps = typeof item.getProps === 'function' ? item.getProps() : {}
	const mergedProps = { ...props, children, ...itemProps }

	// Extract style from mergedProps to merge with our custom styles
	const { style: propStyle, ...otherProps } = mergedProps

	// Merge styles
	const mergedStyle = {
		...propStyle,
		'--tree-padding': `${item.getItemMeta().level * indent}px`,
	} as CSSProperties

	const defaultProps = {
		'data-slot': 'tree-item',
		style: mergedStyle,
		className: cn(
			'z-10 ps-(--tree-padding) outline-hidden select-none not-last:pb-0.5 focus:z-20 data-[disabled]:pointer-events-none data-[disabled]:opacity-50',
			className,
		),
		'data-focus': typeof item.isFocused === 'function' ? item.isFocused() || false : undefined,
		'data-folder': typeof item.isFolder === 'function' ? item.isFolder() || false : undefined,
		'data-selected': typeof item.isSelected === 'function' ? item.isSelected() || false : undefined,
		'data-drag-target':
			typeof item.isDragTarget === 'function' ? item.isDragTarget() || false : undefined,
		'data-search-match':
			typeof item.isMatchingSearch === 'function' ? item.isMatchingSearch() || false : undefined,
		'aria-expanded': item.isExpanded(),
	}

	return (
		<TreeContext.Provider value={{ ...parentContext, currentItem: item }}>
			{useRender({
				defaultTagName: 'button',
				render,
				props: mergeProps<'button'>(defaultProps, otherProps),
			})}
		</TreeContext.Provider>
	)
}

interface TreeItemLabelProps<T> extends HTMLAttributes<HTMLSpanElement> {
	item?: ItemInstance<T>
}

function TreeItemLabel<T>({
	item: propItem,
	children,
	className,
	...props
}: TreeItemLabelProps<T>) {
	const { currentItem, toggleIconType } = useTreeContext()
	const item = propItem || currentItem

	if (!item) {
		console.warn('TreeItemLabel: No item provided via props or context')
		return null
	}

	return (
		<span
			data-slot="tree-item-label"
			className={cn(
				'in-focus-visible:ring-ring/50 bg-background hover:bg-accent in-data-[selected=true]:bg-accent in-data-[selected=true]:text-accent-foreground in-data-[drag-target=true]:bg-accent flex items-center gap-1 transition-colors not-in-data-[folder=true]:ps-7 in-focus-visible:ring-[3px] in-data-[search-match=true]:bg-blue-50! [&_svg]:pointer-events-none [&_svg]:shrink-0',
				'rounded-md',
				'py-1.5',
				'px-2',
				'text-sm',
				className,
			)}
			{...props}
		>
			{item.isFolder() &&
				(toggleIconType === 'plus-minus' ? (
					item.isExpanded() ? (
						<MinusIcon
							className="text-muted-foreground size-3.5"
							stroke="currentColor"
							strokeWidth="1"
						/>
					) : (
						<PlusIcon
							className="text-muted-foreground size-3.5"
							stroke="currentColor"
							strokeWidth="1"
						/>
					)
				) : (
					<ChevronDownIcon className="text-muted-foreground size-4 in-aria-[expanded=false]:-rotate-90" />
				))}
			{children || (typeof item.getItemName === 'function' ? item.getItemName() : null)}
		</span>
	)
}

function TreeDragLine({ className, ...props }: HTMLAttributes<HTMLDivElement>) {
	const { tree } = useTreeContext()

	if (!tree || typeof tree.getDragLineStyle !== 'function') {
		console.warn(
			'TreeDragLine: No tree provided via context or tree does not have getDragLineStyle method',
		)
		return null
	}

	const dragLine = tree.getDragLineStyle()
	return (
		<div
			style={dragLine}
			className={cn(
				'bg-primary before:bg-background before:border-primary absolute z-30 -mt-px h-0.5 w-[unset] before:absolute before:-top-[3px] before:left-0 before:size-2 before:border-2',
				'before:rounded-full',
				className,
			)}
			{...props}
		/>
	)
}

export { Tree, TreeItem, TreeItemLabel, TreeDragLine }
