import { revalidateLogic, useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
	type CreateRedirect,
	DestinationUrlSchema,
	MemoSchema,
	RedirectIdSchema,
} from "shared/schemas";
import * as v from "valibot";
import { SessionExpiredError } from "../api/client";
import { fetchMe } from "../api/me";
import {
	createRedirect,
	deleteRedirect,
	fetchRedirects,
	updateRedirect,
} from "../api/redirects";
import { RedirectListItem } from "../components/RedirectListItem";
import { SessionExpired } from "../components/SessionExpired";

const CreateRedirectFormSchema = v.object({
	id: RedirectIdSchema,
	destination: DestinationUrlSchema,
	memo: MemoSchema,
});

export default function Dashboard() {
	const queryClient = useQueryClient();

	const { data: me } = useQuery({ queryKey: ["me"], queryFn: fetchMe });

	const {
		data: redirects = [],
		isPending,
		error,
	} = useQuery({
		queryKey: ["redirects"],
		queryFn: fetchRedirects,
	});

	const createMutation = useMutation({
		mutationFn: ({ id, ...data }: { id: string } & CreateRedirect) =>
			createRedirect(id, data),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["redirects"] });
		},
	});

	const updateMutation = useMutation({
		mutationFn: ({ id, ...data }: { id: string } & CreateRedirect) =>
			updateRedirect(id, data),
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["redirects"] });
		},
	});

	const deleteMutation = useMutation({
		mutationFn: deleteRedirect,
		onSuccess: () => {
			queryClient.invalidateQueries({ queryKey: ["redirects"] });
		},
	});

	const form = useForm({
		defaultValues: {
			id: "",
			destination: "",
			memo: "",
		},
		validationLogic: revalidateLogic(),
		validators: { onDynamic: CreateRedirectFormSchema },
		onSubmit: async ({ value }) => {
			await createMutation.mutateAsync(value);
			form.reset();
		},
	});

	const handleUpdate = async (id: string, data: CreateRedirect) => {
		try {
			await updateMutation.mutateAsync({ id, ...data });
		} catch (error) {
			console.error("Failed to update redirect:", error);
			throw error;
		}
	};

	const handleDelete = async (id: string) => {
		try {
			await deleteMutation.mutateAsync(id);
		} catch (error) {
			console.error("Failed to delete redirect:", error);
			throw error;
		}
	};

	if (isPending) return <div className="p-8">Loading...</div>;
	if (error instanceof SessionExpiredError)
		return (
			<div className="p-8">
				<SessionExpired />
			</div>
		);
	if (error) return <div className="p-8">Error: {error.message}</div>;

	const isSessionExpired = [
		createMutation.error,
		updateMutation.error,
		deleteMutation.error,
	].some((e) => e instanceof SessionExpiredError);

	return (
		<div className="min-h-screen bg-gray-50">
			<header className="bg-white shadow-sm border-b border-gray-200">
				<div className="max-w-800px mx-auto px-4 py-2 sm:px-8 sm:py-4 flex items-center justify-between">
					<div>
						<h1 className="text-2xl font-bold text-gray-900">
							Redirects Management
						</h1>
						{me && <p className="text-sm text-gray-600 mt-1">{me.email}</p>}
					</div>
					<a
						href="/cdn-cgi/access/logout"
						className="px-3 py-1 text-sm bg-gray-100 text-gray-700 rounded hover:bg-gray-200 transition-colors"
					>
						Sign out
					</a>
				</div>
			</header>

			<main className="max-w-800px mx-auto p-4 sm:p-8 space-y-4 sm:space-y-8">
				{isSessionExpired && <SessionExpired />}
				<section className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
					<h2 className="text-xl font-semibold mb-4 text-gray-900">
						Create New Redirect
					</h2>
					<form
						onSubmit={(e) => {
							e.preventDefault();
							e.stopPropagation();
							form.handleSubmit();
						}}
					>
						<form.Field name="id">
							{(field) => (
								<div className="mb-4">
									<label className="block">
										<span className="text-sm font-medium text-gray-700 mb-1 block">
											ID (alphanumeric, hyphen, underscore)
										</span>
										<input
											type="text"
											value={field.state.value}
											onChange={(e) => field.handleChange(e.target.value)}
											onBlur={field.handleBlur}
											placeholder="my-redirect"
											className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
										/>
									</label>
									{field.state.meta.errors.length > 0 && (
										<div className="text-red-500 text-sm mt-1">
											{field.state.meta.errors.map((err) => (
												<div key={err?.message}>{err?.message}</div>
											))}
										</div>
									)}
								</div>
							)}
						</form.Field>

						<form.Field name="destination">
							{(field) => (
								<div className="mb-4">
									<label className="block">
										<span className="text-sm font-medium text-gray-700 mb-1 block">
											Destination URL
										</span>
										<input
											type="text"
											value={field.state.value}
											onChange={(e) => field.handleChange(e.target.value)}
											onBlur={field.handleBlur}
											placeholder="https://example.com"
											className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
										/>
									</label>
									{field.state.meta.errors.length > 0 && (
										<div className="text-red-500 text-sm mt-1">
											{field.state.meta.errors.map((err) => (
												<div key={err?.message}>{err?.message}</div>
											))}
										</div>
									)}
								</div>
							)}
						</form.Field>

						<form.Field name="memo">
							{(field) => (
								<div className="mb-6">
									<label className="block">
										<span className="text-sm font-medium text-gray-700 mb-1 block">
											Memo (optional)
										</span>
										<textarea
											value={field.state.value}
											onChange={(e) => field.handleChange(e.target.value)}
											onBlur={field.handleBlur}
											placeholder="e.g. Used for the QR code on my business card"
											rows={2}
											className="w-full px-3 py-2 border border-gray-300 rounded-md focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
										/>
									</label>
									{field.state.meta.errors.length > 0 && (
										<div className="text-red-500 text-sm mt-1">
											{field.state.meta.errors.map((err) => (
												<div key={err?.message}>{err?.message}</div>
											))}
										</div>
									)}
								</div>
							)}
						</form.Field>

						<form.Subscribe
							selector={(state) => [state.canSubmit, state.isSubmitting]}
						>
							{([canSubmit, isSubmitting]) => (
								<button
									type="submit"
									disabled={!canSubmit}
									className="px-6 py-2 bg-blue-500 text-white rounded-md font-medium hover:bg-blue-600 disabled:opacity-50 disabled:cursor-not-allowed transition-colors shadow-sm"
								>
									{isSubmitting ? "Creating..." : "Create Redirect"}
								</button>
							)}
						</form.Subscribe>

						{createMutation.isError && (
							<div className="mt-4 p-3 bg-red-50 border border-red-200 rounded-md">
								<p className="text-sm text-red-700">
									{createMutation.error instanceof Error
										? createMutation.error.message
										: "Failed to create redirect"}
								</p>
							</div>
						)}
					</form>
				</section>

				<section className="bg-white rounded-lg shadow-sm border border-gray-200 p-6">
					<h2 className="text-xl font-semibold mb-4 text-gray-900">
						Existing Redirects ({redirects.length})
					</h2>
					{redirects.length === 0 ? (
						<p className="text-gray-500 text-center py-8">
							No redirects found. Create your first redirect above!
						</p>
					) : (
						<ul className="space-y-3">
							{redirects.map((r) => (
								<RedirectListItem
									key={r.id}
									redirect={r}
									onUpdate={handleUpdate}
									onDelete={handleDelete}
									isUpdating={updateMutation.isPending}
									isDeleting={deleteMutation.isPending}
								/>
							))}
						</ul>
					)}
				</section>
			</main>
		</div>
	);
}
