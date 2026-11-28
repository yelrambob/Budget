<script lang="ts">
	import BillForm from '$lib/BillForm.svelte';
	let { data, form } = $props();
</script>

<h1>Edit bill</h1>
{#key data.bill.id}
	<BillForm categories={data.categories} bill={data.bill} error={form?.error} />
{/key}
