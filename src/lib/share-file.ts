export function saveFile(file: File) {
	const url = URL.createObjectURL(file);
	const link = document.createElement("a");
	link.href = url;
	link.download = file.name;
	document.body.appendChild(link);
	link.click();
	link.remove();
	URL.revokeObjectURL(url);
}

export function canShareFile(file: File) {
	return (
		window.matchMedia("(pointer: coarse)").matches &&
		Boolean(navigator.canShare?.({ files: [file] }))
	);
}
