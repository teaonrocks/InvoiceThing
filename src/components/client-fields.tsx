import type { ComponentProps } from "react";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import type { ClientField, ClientValues } from "@/lib/client-form";
import { cn } from "@/lib/utils";

type FieldsProps = {
	idPrefix: string;
	values: ClientValues;
	onChange: (field: ClientField, value: string) => void;
	autoFocus?: boolean;
};

function Field({
	field,
	label,
	className,
	idPrefix,
	values,
	onChange,
	...props
}: {
	field: ClientField;
	label: string;
} & FieldsProps &
	Omit<ComponentProps<typeof Input>, "onChange" | "value" | "id">) {
	const id = `${idPrefix}-${field}`;
	return (
		<div className={cn("grid gap-2", className)}>
			<Label htmlFor={id}>{label}</Label>
			<Input
				id={id}
				value={values[field]}
				onChange={(event) => onChange(field, event.target.value)}
				{...props}
			/>
		</div>
	);
}

export function ClientContactFields({ autoFocus, ...props }: FieldsProps) {
	return (
		<>
			<Field
				{...props}
				field="name"
				label="Name *"
				autoFocus={autoFocus}
				required
			/>
			<Field
				{...props}
				field="email"
				label="Email"
				type="email"
				placeholder="client@example.com"
			/>
			<Field
				{...props}
				field="contactPerson"
				label="Contact person"
				placeholder="John Doe"
			/>
		</>
	);
}

export function ClientAddressFields({ autoFocus, ...props }: FieldsProps) {
	return (
		<div className="grid grid-cols-2 gap-x-3 gap-y-4">
			<Field
				{...props}
				field="streetName"
				label="Street name"
				placeholder="123 Main Street"
				className="col-span-2"
				autoFocus={autoFocus}
			/>
			<Field
				{...props}
				field="buildingName"
				label="Building name"
				placeholder="Sunrise Plaza"
			/>
			<Field
				{...props}
				field="unitNumber"
				label="Unit number"
				placeholder="12-34"
			/>
			<Field
				{...props}
				field="postalCode"
				label="Postal code"
				placeholder="123456"
			/>
		</div>
	);
}
