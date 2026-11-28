<script lang="ts">
	import BillForm from '$lib/BillForm.svelte';
	let { data, form } = $props();
</script>

<h1>Add a bill</h1>
<BillForm categories={data.categories} error={form?.error} />
