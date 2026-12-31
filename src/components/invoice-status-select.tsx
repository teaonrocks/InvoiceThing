import { useState, useTransition } from "react";
import {
	Select,
	SelectContent,
	SelectItem,
	SelectTrigger,
	SelectValue,
} from "@/components/ui/select";
import { cn } from "@/lib/utils";
import type { InvoiceStatus } from "@/components/invoice-status-badge";
import { useOptimisticAction } from "@/hooks/use-optimistic-action";

export type InvoiceStatusOption = {
	value: InvoiceStatus;
	label: string;
	color: string;
};

export const INVOICE_STATUS_OPTIONS: InvoiceStatusOption[] = [
	{ value: "draft", label: "Draft", color: "bg-status-draft" },
	{ value: "sent", label: "Sent", color: "bg-status-sent" },
	{ value: "paid", label: "Paid", color: "bg-status-paid" },
	{ value: "overdue", label: "Overdue", color: "bg-status-overdue" },
];

const TRIGGER_TINTS: Record<InvoiceStatus, string> = {
	draft: "bg-status-draft-bg text-status-draft-fg",
	sent: "bg-status-sent-bg text-status-sent-fg",
	paid: "bg-status-paid-bg text-status-paid-fg",
	overdue: "bg-status-overdue-bg text-status-overdue-fg",
};

export function InvoiceStatusSelect({
	value,
	defaultValue,
	onValueChange,
	disabled,
	triggerClassName,
}: {
	value?: InvoiceStatus;
	defaultValue?: InvoiceStatus;
	onValueChange: (value: InvoiceStatus) => void | Promise<void>;
	disabled?: boolean;
	triggerClassName?: string;
}) {
	const isControlled = value !== undefined;
	const [selectedValueState, setSelectedValueState] = useState<
		InvoiceStatus | undefined
	>(defaultValue);
	const [isUncontrolledPending, setIsUncontrolledPending] = useState(false);
	const [, startTransition] = useTransition();

	const controlled = useOptimisticAction(
		value ?? defaultValue ?? "draft",
		async (next) => {
			await onValueChange(next);
		},
	);

	const selectedValue = isControlled
		? controlled.value
		: (selectedValueState ?? defaultValue);
	const selectedOption = INVOICE_STATUS_OPTIONS.find(
		(option) => option.value === selectedValue,
	);

	const handleValueChange = (nextValue: InvoiceStatus) => {
		if (isControlled) {
			controlled.commit(nextValue);
			return;
		}

		if (isUncontrolledPending) return;

		const previousValue = selectedValueState ?? defaultValue ?? "draft";

		startTransition(async () => {
			setIsUncontrolledPending(true);
			setSelectedValueState(nextValue);
			try {
				await onValueChange(nextValue);
			} catch (error) {
				setSelectedValueState(previousValue);
				throw error;
			} finally {
				setIsUncontrolledPending(false);
			}
		});
	};

	const isPending = controlled.isPending || isUncontrolledPending;

	return (
		<Select
			value={selectedValue}
			onValueChange={(next) => handleValueChange(next as InvoiceStatus)}
			disabled={disabled || isPending}
		>
			<SelectTrigger
				aria-label="Invoice status"
				className={cn(
					"motion-safe:transition-[background-color,color,box-shadow] w-[132px] rounded-full border-transparent font-semibold data-[size=default]:h-9",
					selectedValue && TRIGGER_TINTS[selectedValue],
					triggerClassName,
				)}
			>
				<SelectValue placeholder="Select status">
					{selectedOption ? (
						<span className="flex items-center gap-2">
							<span
								className={cn(
									"h-2.5 w-2.5 shrink-0 rounded-full motion-safe:transition-colors",
									selectedOption.color,
								)}
							/>
							{selectedOption.label}
						</span>
					) : null}
				</SelectValue>
			</SelectTrigger>
			<SelectContent>
				{INVOICE_STATUS_OPTIONS.map((option) => (
					<SelectItem
						key={option.value}
						value={option.value}
						textValue={option.label}
					>
						<span
							className={cn(
								"mr-2 inline-block h-2.5 w-2.5 shrink-0 rounded-full align-middle",
								option.color,
							)}
						/>
						{option.label}
					</SelectItem>
				))}
			</SelectContent>
		</Select>
	);
}
