import { useId } from "react";
import { Monitor, Moon, Sun } from "lucide-react";
import { useTheme } from "next-themes";

const THEMES = [
	{ value: "system", label: "System", icon: Monitor },
	{ value: "light", label: "Light", icon: Sun },
	{ value: "dark", label: "Dark", icon: Moon },
] as const;

export function ThemeToggle() {
	const name = useId();
	const { theme = "system", setTheme } = useTheme();

	return (
		<fieldset className="flex w-full rounded-full bg-foreground/8 p-1 sm:w-fit">
			<legend className="sr-only">Theme</legend>
			{THEMES.map(({ value, label, icon: Icon }) => (
				<label
					key={value}
					className="relative flex h-9 flex-1 cursor-pointer items-center justify-center gap-2 rounded-full px-4 text-sm font-semibold transition-colors has-checked:bg-primary has-checked:text-primary-foreground has-focus-visible:ring-2 has-focus-visible:ring-ring has-focus-visible:ring-offset-2 has-focus-visible:ring-offset-background"
				>
					<input
						type="radio"
						name={name}
						value={value}
						checked={theme === value}
						onChange={() => setTheme(value)}
						className="peer sr-only"
					/>
					<Icon
						className="size-4 motion-safe:peer-checked:animate-in motion-safe:peer-checked:zoom-in-75 motion-safe:duration-200"
						aria-hidden="true"
					/>
					{label}
				</label>
			))}
		</fieldset>
	);
}
