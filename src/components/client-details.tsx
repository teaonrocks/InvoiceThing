import {
	useEffect,
	useRef,
	useState,
	type Dispatch,
	type FormEvent,
	type KeyboardEvent,
	type SetStateAction,
} from "react";
import { Pencil } from "lucide-react";
import type { Doc } from "@/../convex/_generated/dataModel";
import { ClientAddressFields } from "@/components/client-fields";
import { Button } from "@/components/ui/button";
import { useSaveClient } from "@/hooks/use-save-client";
import {
	editClient,
	getClientValues,
	hasClientChanges,
	type ClientField,
	type ClientValues,
} from "@/lib/client-form";
import { formatAddressParts } from "@/lib/utils";

const TEXT_DETAILS = [
	{ field: "name", label: "Name", type: "text" },
	{ field: "contactPerson", label: "Contact person", type: "text" },
	{ field: "email", label: "Email", type: "email" },
] as const;

type Detail = (typeof TEXT_DETAILS)[number]["field"] | "address";

/** What is being typed into each open detail. A closed one has no draft. */
export type ClientDrafts = Partial<Record<Detail, Partial<ClientValues>>>;

export function hasDraftChanges(client: Doc<"clients">, drafts: ClientDrafts) {
	return Object.values(drafts).some(
		(draft) => draft && hasClientChanges(client, draft),
	);
}

const detailId = (detail: Detail) => `client-detail-${detail}`;
const inputIdOf = (detail: Detail) => `${detailId(detail)}-input`;

function getError(detail: Detail, draft: Partial<ClientValues>) {
	if (detail === "name" && draft.name?.trim() === "") return "Enter a name";
	if (detail !== "email") return undefined;
	// The browser's own check, so the side panel accepts the same addresses
	const input = document.getElementById(inputIdOf(detail));
	return input instanceof HTMLInputElement && input.validity.typeMismatch
		? "Enter a valid email address"
		: undefined;
}

export function ClientDetails({
	client,
	drafts,
	setDrafts,
}: {
	client: Doc<"clients">;
	drafts: ClientDrafts;
	setDrafts: Dispatch<SetStateAction<ClientDrafts>>;
}) {
	const saveClient = useSaveClient();
	const [errors, setErrors] = useState<Partial<Record<Detail, string>>>({});
	const returnFocusTo = useRef<Detail | null>(null);

	// Closing a detail from the keyboard would otherwise lose the user's place
	useEffect(() => {
		const detail = returnFocusTo.current;
		if (!detail || drafts[detail]) return;
		returnFocusTo.current = null;
		document.getElementById(detailId(detail))?.focus();
	}, [drafts]);

	const open = (detail: Detail) =>
		setDrafts((current) => ({ ...current, [detail]: {} }));

	const close = (detail: Detail) => {
		setErrors((current) => ({ ...current, [detail]: undefined }));
		setDrafts((current) => ({ ...current, [detail]: undefined }));
	};

	const change = (detail: Detail, field: ClientField, value: string) => {
		setErrors((current) => ({ ...current, [detail]: undefined }));
		setDrafts((current) => ({
			...current,
			[detail]: editClient(client, current[detail] ?? {}, field, value),
		}));
	};

	const save = async (detail: Detail) => {
		const draft = drafts[detail];
		if (!draft) return;
		if (!hasClientChanges(client, draft)) {
			close(detail);
			return;
		}
		const error = getError(detail, draft);
		if (error) {
			returnFocusTo.current = null;
			setErrors((current) => ({ ...current, [detail]: error }));
			return;
		}
		close(detail);
		if (!(await saveClient(client, draft))) {
			setDrafts((current) => ({
				...current,
				// The detail may be open again, with newer typing to keep
				[detail]: { ...draft, ...current[detail] },
			}));
		}
	};

	const keyboardProps = (detail: Detail) => ({
		onSubmit: (event: FormEvent) => {
			event.preventDefault();
			returnFocusTo.current = detail;
			void save(detail);
		},
		onKeyDown: (event: KeyboardEvent) => {
			if (event.key !== "Escape") return;
			returnFocusTo.current = detail;
			close(detail);
		},
	});

	const values = getClientValues(client);

	return (
		<div className="space-y-1 rounded-3xl bg-card p-2.5">
			{TEXT_DETAILS.map(({ field, label, type }) => {
				const draft = drafts[field];
				const error = errors[field];
				const inputId = inputIdOf(field);
				return draft ? (
					<form
						key={field}
						noValidate
						className="rounded-2xl bg-background px-3.5 py-2.5 ring-2 ring-ring"
						{...keyboardProps(field)}
					>
						<div className="flex justify-between gap-2 text-sm text-muted-foreground">
							<label htmlFor={inputId}>{label}</label>
							<span className="hidden pointer-fine:inline" aria-hidden="true">
								Enter to save
							</span>
						</div>
						<input
							id={inputId}
							type={type}
							autoFocus
							enterKeyHint="done"
							autoComplete="off"
							className="block h-6 w-full bg-transparent text-base outline-none md:text-sm"
							value={draft[field] ?? values[field]}
							onChange={(event) => change(field, field, event.target.value)}
							onBlur={(event) => {
								// Still focused means the user only switched windows
								if (document.activeElement === event.currentTarget) return;
								void save(field);
							}}
							aria-invalid={error ? true : undefined}
							aria-describedby={error ? `${inputId}-error` : undefined}
						/>
						{error ? (
							<p
								id={`${inputId}-error`}
								role="alert"
								className="mt-1 text-sm text-destructive"
							>
								{error}
							</p>
						) : null}
					</form>
				) : (
					<DetailButton
						key={field}
						detail={field}
						label={label}
						value={values[field]}
						onClick={() => open(field)}
					/>
				);
			})}
			{drafts.address ? (
				<form
					aria-label="Address"
					className="space-y-4 rounded-2xl bg-background p-3.5 ring-2 ring-ring"
					{...keyboardProps("address")}
				>
					<ClientAddressFields
						idPrefix={detailId("address")}
						values={getClientValues(client, drafts.address)}
						onChange={(field, value) => change("address", field, value)}
						autoFocus
					/>
					<div className="flex justify-end gap-2">
						<Button
							type="button"
							variant="outline"
							size="sm"
							onClick={() => {
								returnFocusTo.current = "address";
								close("address");
							}}
						>
							Cancel
						</Button>
						<Button type="submit" size="sm">
							Save
						</Button>
					</div>
				</form>
			) : (
				<DetailButton
					detail="address"
					label="Address"
					value={formatAddressParts(client)}
					onClick={() => open("address")}
				/>
			)}
		</div>
	);
}

function DetailButton({
	detail,
	label,
	value,
	onClick,
}: {
	detail: Detail;
	label: string;
	value: string | undefined;
	onClick: () => void;
}) {
	return (
		<button
			type="button"
			id={detailId(detail)}
			onClick={onClick}
			className="group flex w-full items-center justify-between gap-3 rounded-2xl px-3.5 py-2.5 text-left transition-colors hover:bg-foreground/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
		>
			<span className="min-w-0">
				<span className="block text-sm text-muted-foreground">
					<span className="sr-only">Edit </span>
					{label}
				</span>
				<span className="block whitespace-pre-line break-words text-base leading-6 md:text-sm md:leading-6">
					{value || <span className="text-muted-foreground">Not set</span>}
				</span>
			</span>
			<Pencil
				aria-hidden="true"
				className="size-3.5 shrink-0 text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100 pointer-coarse:opacity-100"
			/>
		</button>
	);
}
